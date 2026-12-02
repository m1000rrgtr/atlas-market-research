const $=id=>document.getElementById(id);
const fmt=n=>Number.isFinite(n)?n.toLocaleString('zh-TW',{maximumFractionDigits:2}):'—';
const pct=n=>Number.isFinite(n)?fmt(n)+'%':'—';
const signedPct=n=>Number.isFinite(n)?(n>0?'▲ +':n<0?'▼ ':'')+fmt(n)+'%':'—';
const tw=s=>s?new Date(s).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false}):'—';
function el(tag,txt,cls){const x=document.createElement(tag);if(txt!=null)x.textContent=txt;if(cls)x.className=cls;return x}
function link(txt,url){const a=el('a',txt);try{const u=new URL(url);if(['https:','http:'].includes(u.protocol)){a.href=u.href;a.rel='noopener noreferrer';a.target='_blank'}}catch{}return a}
function btn(txt,fn){const b=el('button',txt);b.onclick=fn;return b}
function table(headers,rows){let wrap=el('div',null,'scroll'),t=el('table'),head=el('tr');headers.forEach(s=>head.append(el('th',s)));t.append(head);for(let vals of rows){let tr=el('tr');for(let v of vals){let td=el('td');if(v instanceof Node)td.append(v);else td.textContent=v??'—';tr.append(td)}t.append(tr)}wrap.append(t);return wrap}
async function api(path,body,signal){let r=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal}:{signal});let d=await r.json();if(!r.ok)throw Error(d.error||'HTTP '+r.status);return d}
const state={view:'home',symbol:'2330',market:'TWSE',h:5,tab:'finance',history:null,instrument:null,all:[],watch:[],watchOK:false,serial:0,limit:40,flowLoad:0};
const horizons={1:'隔日',5:'下週',21:'下個月',63:'下一季',252:'未來一年'};
let controller=null;
function msg(t){$('message').textContent=t}
function outlook(){
 const out=$('outlooks');out.replaceChildren();const d=state.history;if(!d)return;
 $('cutoff').textContent='依 '+d.rows.at(-1).date+' 收盤估計 · 未還原價格';
 for(const f of d.outlooks){
   const b=btn('',()=>{state.h=f.h;outlook();$('forecastinfo').open=true});b.classList.toggle('on',state.h===f.h);b.setAttribute('aria-pressed',String(state.h===f.h));
   b.append(el('small',horizons[f.h]+' · '+f.h+' 交易日'),el('strong',f.stance||'資料不足',f.score>=60?'up':f.score<=40?'dn':''),el('span',f.score==null?'—':f.score+' / 100'),el('small',f.target==null?'暫無估值':'情境中位 '+fmt(f.target)+' 元'));out.append(b)
 }
 const f=d.outlooks.find(x=>x.h===state.h),box=$('rationale');box.replaceChildren();
 if(!f?.backtest){box.textContent=f?.reason||'資料不足';return}
 const b=f.backtest,summary=el('p',horizons[f.h]+'估計　'+pct(100*f.median)+'　｜　歷史相似情境價格範圍 '+fmt(f.low_price)+' – '+fmt(f.high_price)+' 元');
 const grid=el('div',null,'two');
 const trend=d.rows.at(-1).close>d.study.ma20;
 const k=el('div');k.append(el('b','看多依據'),el('p',(trend?'收盤高於 20 日均線。':'收盤尚未站上 20 日均線。')+(f.median>0?'相似樣本的報酬中位數為正。':'相似樣本的中位報酬尚未支持看多。')));
 const j=el('div');j.append(el('b','看空與反例'),el('p',(f.low<0?'相似樣本下緣為 '+pct(100*f.low)+'。':'歷史樣本仍可能低估下跌風險。')+(b.n<8?'獨立回測期間少，評估證據有限。':b.mae>=b.baseline_mae?'本期間回測誤差未優於零報酬基準。':'回測誤差低於零報酬基準，未來表現仍有變數。')));
 const range=el('div',null,'range');range.setAttribute('aria-label','歷史情境估價範圍');
 const marker=el('i');marker.style.left=Math.max(0,Math.min(100,100*(f.target-f.low_price)/(f.high_price-f.low_price||1)))+'%';range.append(marker);
 grid.append(k,j);box.append(summary,range,grid,el('small','樣本外評估 '+b.n+' 次 · 模型平均絕對誤差 '+pct(b.mae)+' · 零報酬基準 '+pct(b.baseline_mae)+' · 分數代表模型看好程度'));
}
function renderCompany(d){
 const c=d.company||{},field=(a,b)=>String(c[a]??c[b]??'').trim();
 $('fullname').textContent=field('公司名稱','CompanyName')||state.instrument?.name||state.symbol;
 const profile=$('profile');profile.replaceChildren();
 if(d.company){const descriptions=[['董事長',field('董事長','Chairman')],['成立',field('成立日期','DateOfIncorporation')],['掛牌',field('上市日期','DateOfListing')],['產業代碼',field('產業別','SecuritiesIndustryCode')]].filter(x=>x[1]);profile.append(el('small',descriptions.map(x=>x.join(' ')).join('　')),el('br'),link('公司主檔 ↗',d.profile_source),el('small','　取得 '+tw(d.profile_fetched_at)));}
 if(d.profile_error)profile.append(el('p','主檔更新失敗 · '+d.profile_error,'warn'));
 const f=d.financial,box=$('finance'),scale=$('scale');box.replaceChildren();scale.replaceChildren();if(d.finance_error)box.append(el('p',d.finance_error,'warn'));if(!f?.rows?.length){box.append(el('p','此標的目前沒有可用的公司財報。'));return}
 const r=f.rows.at(-1),billion=v=>Number.isFinite(v)?fmt(v/1e8):'—';
 box.append(el('h3',state.symbol+' · '+r.date+' 財報期末'),el('p',r.IncomeAfterTaxes==null?'本期淨利待確認':r.IncomeAfterTaxes>0?'本期公司獲利為正。':r.IncomeAfterTaxes<0?'本期公司出現淨損。':'本期淨利為零。'));
 const m=el('div',null,'metrics');for(const [l,v] of [['營收（億元）',billion(r.Revenue)],['稅後淨利（億元）',billion(r.IncomeAfterTaxes)],['每股盈餘（元）',fmt(r.EPS)],['毛利率',pct(r.gross_margin)],['營業利益率',pct(r.operating_margin)]]){const x=el('div',null,'metric');x.append(el('small',l),el('b',v));m.append(x)}
 const scaleBlock=el('div',null,'business-section');scaleBlock.append(el('b','規模與最新獲利'),el('p',r.date+' 財報期末營收 '+billion(r.Revenue)+' 億元，稅後淨利 '+billion(r.IncomeAfterTaxes)+' 億元，EPS '+fmt(r.EPS)+' 元。數字為該財報期間口徑。'));scale.append(scaleBlock);
 box.append(m,table(['財報期末','營收（億元）','淨利（億元）','EPS','毛利率','淨利率'],f.rows.slice(-12).reverse().map(r=>[r.date,billion(r.Revenue),billion(r.IncomeAfterTaxes),fmt(r.EPS),pct(r.gross_margin),pct(r.net_margin)])),link(f.source,f.source_url),el('small','　取得 '+tw(f.fetched_at)));
}
function renderEvents(d){
 let b=$('business');b.replaceChildren();if(d.business){for(const [label,value] of [['主要業務',d.business.summary],['靠什麼獲利',d.business.profit_model],['近期布局',d.business.focus],['未來展望與風險',d.business.outlook]]){if(!value)continue;const section=el('div',null,'business-section');section.append(el('b',label),el('p',value));b.append(section)}b.append(link(d.business.source+' ↗',d.business.url),el('small','　'+(d.business.kind||'')+' · '+(d.business.as_of||'—')))}else b.append(el('p','尚無已核實的業務摘要。','hint'));
 const quote=state.instrument;
 const entries=$('filings'),brief=$('brief');entries.replaceChildren();brief.replaceChildren();
 for(const source of d.sources||[]){entries.append(link(source.label,source.url),el('small','　取得 '+tw(source.fetched_at)));if(source.error)entries.append(el('p','更新失敗 · '+source.error,'warn'))}
 if(!d.events.length){const note=d.sources?.some(s=>s.error)?'公告更新失敗，暫無可讀紀錄。':'已收錄的公告中，暫無此公司近期訊息。';brief.append(el('p',note,'hint'));entries.append(el('p',note));}
 for(const [i,e] of d.events.entries()){
   let section=el('details',null,'entry');section.append(el('summary',e.date+'　'+e.kind+'　'+e.title));
   if(e.meeting_date)section.append(el('h3','法說場次 '+e.meeting_date+' '+(e.meeting_time||'')));
   section.append(el('p',e.detail),link(e.source,e.url));
   let follow=e.kind==='合約相關公告'?'後續可對照合約是否生效、履約時程與營收認列。':e.kind==='法說會'?'可核對法說簡報中的營收展望、毛利率與資本支出。':/營收|盈餘|財報|股利/.test(e.title)?'可對照本期財報與去年同期，確認營收、淨利或股利變化。':null;
   if(follow)section.append(el('p',follow,'hint'));entries.append(section);
   if(i<2)brief.append(el('small',e.date+' · '+e.kind),el('p',e.title),...(e.meeting_date?[el('b','法說 '+e.meeting_date+' '+(e.meeting_time||''))]:[]));
 }
 if(d.recent_updates?.length){const recent=el('div',null,'business-section');recent.append(el('b','近期投資與布局公告'));for(const event of d.recent_updates){const row=el('p');row.append(el('small',event.date+'　'),link(event.title,event.url));recent.append(row)}b.append(recent)}
 brief.append(btn('查看公告與來源',()=>{setTab('events');$('tabs').scrollIntoView({block:'start'})}));
 if(quote?.pct!=null){
   const same=d.events.filter(e=>e.date===quote.date);
   entries.prepend(el('p',quote.date+' 收盤變動 '+pct(quote.pct)+'，已收錄同日公告 '+same.length+' 則。公告與漲跌的直接因果仍待證實。','hint'));
 }
 for(const r of d.references||[])entries.append(link(r.label+' ↗　',r.url));
}
function renderHeadlines(d){
 const box=$('headlines'),brief=$('headbrief');brief.replaceChildren();box.replaceChildren(el('h3','媒體報導'));
 const note=el('small','只顯示最近 '+(d.window_hours||48)+' 小時內有完整發布時間的國內外報導。媒體內容仍需回原文查證。');
 box.append(note,el('br'));for(const source of d.sources||[])box.append(link(source.label+' ↗　',source.url));box.append(el('small','取得 '+tw(d.fetched_at)));
 if(d.stale||d.errors?.length)box.append(el('p',d.stale?'來源暫時無法更新，顯示最後有效內容。':'部分新聞來源暫時無法更新。','warn'));
 if(!d.items.length){box.append(el('p','近 48 小時未查得此公司的具時間戳新聞。','hint'));brief.append(el('hr'),el('h3','近期媒體報導'),el('p','近 48 小時未查得具時間戳報導。','hint'));return}
 for(const story of d.items){
   const item=el('p',null,'news-item');item.append(link(story.title,story.url),el('small',tw(story.published_at)+' · '+story.publisher+(story.language==='international'?' · 國際來源':'')));box.append(item);
 }
 const story=d.items[0];brief.append(el('hr'),el('h3','48 小時內媒體報導'),el('small',tw(story.published_at)+' · '+story.publisher),el('br'),link(story.title,story.url));
}
function renderFlows(d){const box=$('chips');box.replaceChildren();for(const k of ['institutions','holders','brokers']){const s=d[k];box.append(el('h3',s.label+(s.date?'　'+s.date:'')));if(s.rows.length)box.append(table(s.columns,s.rows));else if(k!=='brokers')box.append(el('p',s.status==='unavailable'?'來源暫時無法取得':'來源沒有此標的紀錄','hint'));if(s.error)box.append(el('p','來源狀態 · '+s.error,'warn'));box.append(el('p',s.note,'hint'),link(s.source+' ↗',s.source_url),el('small',s.fetched_at?'　取得 '+tw(s.fetched_at):''),el('hr'))}}
function drawIndex(rows){
 const canvas=$('marketplot'),ctx=canvas.getContext('2d'),w=canvas.clientWidth,h=canvas.clientHeight,ratio=window.devicePixelRatio||1;canvas.width=w*ratio;canvas.height=h*ratio;ctx.scale(ratio,ratio);ctx.clearRect(0,0,w,h);if(!rows?.length)return;
 const pad={l:8,r:58,t:20,b:28},values=rows.map(row=>row.close),lo=Math.min(...values),hi=Math.max(...values),range=hi-lo||1,x=i=>pad.l+i*(w-pad.l-pad.r)/(rows.length-1||1),y=v=>h-pad.b-(v-lo)/range*(h-pad.t-pad.b);
 ctx.font='12px system-ui';ctx.lineWidth=1;for(let i=0;i<4;i++){const value=lo+i*range/3,yy=y(value);ctx.strokeStyle='#293443';ctx.beginPath();ctx.moveTo(pad.l,yy);ctx.lineTo(w-pad.r,yy);ctx.stroke();ctx.fillStyle='#a3b1c3';ctx.fillText(fmt(value),w-pad.r+5,yy+4)}
 const gradient=ctx.createLinearGradient(0,pad.t,0,h-pad.b);gradient.addColorStop(0,'rgba(140,227,205,.28)');gradient.addColorStop(1,'rgba(140,227,205,0)');ctx.beginPath();rows.forEach((row,i)=>i?ctx.lineTo(x(i),y(row.close)):ctx.moveTo(x(i),y(row.close)));ctx.lineTo(x(rows.length-1),h-pad.b);ctx.lineTo(x(0),h-pad.b);ctx.closePath();ctx.fillStyle=gradient;ctx.fill();ctx.beginPath();rows.forEach((row,i)=>i?ctx.lineTo(x(i),y(row.close)):ctx.moveTo(x(i),y(row.close)));ctx.strokeStyle='#8ce3cd';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#a3b1c3';ctx.fillText(rows[0].date,pad.l,h-6);ctx.fillText(rows.at(-1).date,w-pad.r-72,h-6)
}
function renderHome(d){state.home=d;
 $('homebias').textContent=d.bias;$('homebias').className=d.bias==='偏多'?'up':d.bias==='偏空'?'dn':'';$('homeasof').textContent='整理 '+tw(d.fetched_at);$('indexclose').textContent=fmt(d.latest?.close);$('indexchange').textContent=(d.latest?.change>0?'▲ +':d.latest?.change<0?'▼ ':'')+fmt(d.latest?.change)+' 點';$('indexchange').className=d.latest?.change>0?'up':d.latest?.change<0?'dn':'';$('indexdate').textContent=d.latest?.date||'—';$('indexsource').replaceChildren(link('證交所大盤成交資訊 ↗',d.source_url));drawIndex(d.index);
 const breadth=$('breadth');breadth.replaceChildren();for(const row of d.breadth||[]){const card=el('div',null,'market-card');card.append(el('b',(row.market==='TWSE'?'上市':'上櫃')+' · '+row.date),el('small','上漲 '+row.advances+'　下跌 '+row.declines+'　平盤 '+row.unchanged+(row.stale?' · 使用最後資料':'')));breadth.append(card)}
 const news=$('homenews');news.replaceChildren();if(!d.headlines?.length)news.append(el('p','最近 48 小時的國際新聞來源暫時無法取得。','hint'));for(const story of d.headlines||[]){const item=el('div',null,'news-item');item.append(link(story.title,story.url),el('small',tw(story.published_at)+' · '+story.publisher));news.append(item)}
 const themes=$('themes');themes.replaceChildren();for(const row of d.themes||[]){const card=el('article',null,'theme');card.append(el('span',row.label,'tag'),link(row.headline.title,row.headline.url),el('small',tw(row.headline.published_at)+' · '+row.headline.publisher),el('p',row.impact));themes.append(card)}
 $('homebull').replaceChildren(...(d.bull||[]).map(text=>el('p',text)));$('homebear').replaceChildren(...(d.bear||[]).map(text=>el('p',text)));if(d.errors?.length)msg('部分外部來源暫時無法更新，已保留可取得的市場資料。')
}
async function showHome(load=true){state.view='home';controller?.abort();$('home').hidden=false;$('research').hidden=true;history.replaceState(null,'','#home');document.title='ATLAS 台股研究';if(load){try{renderHome(await api('/api/home'))}catch(e){msg('首頁資料暫時無法取得 · '+e.message)}}window.scrollTo({top:0,behavior:'smooth'})}
function params(){return '?symbol='+encodeURIComponent(state.symbol)+'&market='+state.market}
async function guarded(path,render,onError){const id=state.serial;try{const d=await api(path,null,controller.signal);if(id===state.serial){if(d.symbol!==state.symbol)throw Error('代碼不一致');render(d)}}catch(e){if(id===state.serial)onError(e.message)}}
function flows(){if(state.flowLoad===state.serial)return;state.flowLoad=state.serial;guarded('/api/flows'+params(),renderFlows,m=>{$('chips').textContent=m;state.flowLoad=0})}
function setTab(t){state.tab=t;for(const b of $('tabs').children){const on=b.dataset.tab===t;b.classList.toggle('on',on);$(b.dataset.tab).hidden=!on}if(t==='chips')flows();if(t==='market')marketRows();if(t==='world')world()}
async function select(symbol,market,scroll=false){
 state.view='stock';$('home').hidden=true;$('research').hidden=false;controller?.abort();controller=new AbortController();state.serial++;state.quote=null;state.symbol=symbol;state.market=market;state.instrument=state.all.find(x=>x.symbol===symbol&&x.market===market);state.history=null;$('current').textContent='—';$('currentdate').textContent='';
 $('historysource').textContent='正在取得 '+symbol+' 的日線';const q=state.instrument;$('ticker').textContent=symbol+' · '+market;$('name').textContent=q?.name||symbol;$('price').textContent=fmt(q?.close);
 $('move').textContent=q?.pct!=null?signedPct(q.pct):'';$('move').className=q?.pct>0?'up':'dn';$('asof').textContent=q?market+' 盤後 · '+q.date:'等待最近日線';
 for(const id of ['profile','business','scale','brief','fullname','finance','filings','headlines','headbrief','chips','historysource','rationale','depth'])$(id).textContent='載入中…';
 $('cutoff').textContent='';$('outlooks').replaceChildren();resetBars();syncWatch();
 if(scroll)window.scrollTo({top:0,behavior:'smooth'});
 history.replaceState(null,'','#'+market+':'+symbol);document.title=symbol+' '+(q?.name||'')+' · ATLAS 個股研究';
 guarded('/api/history'+params()+'&h=5',d=>{state.history=d;resetBars();outlook();const last=d.rows.at(-1);$('current').textContent=d.study.label||'資料不足';$('currentdate').textContent=last.date+' 日線 · 收盤與 MA5／20';
   $('dayohlc').textContent='開 '+fmt(last.open)+'　高 '+fmt(last.high)+'　低 '+fmt(last.low)+'　收 '+fmt(last.close);$('dayvol').textContent='成交量 '+fmt(last.volume)+' 股';
   if((!state.quote?.price||state.quote.date<last.date)&&(!q||q.date<last.date)){$('price').textContent=fmt(last.close);const prev=d.rows.at(-2),change=prev?100*(last.close/prev.close-1):null;$('move').textContent=change==null?'':signedPct(change);$('move').className=change>0?'up':'dn';$('asof').textContent='FinMind 日收盤 · '+last.date}
   if(state.quote)renderQuote(state.quote);
   $('historysource').textContent=d.source+' · '+d.basis+' · 取得 '+tw(d.fetched_at)+(d.error?' · 更新失敗，顯示最後版本':'');
 },m=>{$('current').textContent='資料不足';$('historysource').textContent=m;$('rationale').textContent='缺少有效日線，無法產生情境。'});
 guarded('/api/headlines'+params(),renderHeadlines,m=>{$('headlines').textContent=m;$('headbrief').textContent='媒體索引暫無資料。'});
 refreshQuote();
 guarded('/api/company'+params(),renderCompany,m=>{$('finance').textContent=m;$('profile').textContent=m;$('fullname').textContent=q?.name||symbol});
 guarded('/api/events'+params(),renderEvents,m=>{for(const id of ['filings','brief','business'])$(id).textContent=m});
 if(state.tab==='chips')flows();
}
function syncWatch(){const has=state.watch.includes(state.symbol);$('star').textContent=has?'★ 已追蹤':'☆ 追蹤';$('star').disabled=!state.watchOK;$('watch').replaceChildren();for(const s of state.watch){const r=state.all.find(x=>x.symbol===s);$('watch').append(btn(s+' '+(r?.name||''),()=>select(s,r?.market||'TWSE',true)))}}
function marketRows(){const list=state.all.filter(x=>(!$('exchange').value||x.market===$('exchange').value)&&(!$('universe').value||x.kind===$('universe').value)&&(x.symbol+x.name).includes($('filter').value.trim()));$('marketrows').replaceChildren(el('p',list.length+' 筆 · 依成交金額排序','hint'),...['TWSE','TPEX'].flatMap(m=>{const rows=list.filter(x=>x.market===m);return rows.length?[el('small',(m==='TWSE'?'上市':'上櫃')+' '+rows[0].date+'　上漲 '+rows.filter(r=>r.change>0).length+'　下跌 '+rows.filter(r=>r.change<0).length+'　平盤 '+rows.filter(r=>r.change===0).length+'　'),link('來源 ↗　',rows[0].source)]:[]}),table(['證券','市場','收盤','漲跌幅','成交量（股）','資料日'],list.slice(0,state.limit).map(r=>[btn(r.symbol+' '+r.name,()=>select(r.symbol,r.market,true)),r.market,fmt(r.close),pct(r.pct),fmt(r.volume),r.date])));$('more').hidden=state.limit>=list.length}
async function world(){try{const d=await api('/api/news');$('world').replaceChildren(el('h3','聯準會官方公告'));for(const r of d.items||[]){const p=el('p');p.append(link(r.title,r.url),el('small','　'+tw(r.published)));$('world').append(p)}if(d.error)$('world').append(el('p',d.error))}catch(e){$('world').textContent=e.message}}
async function loadMarket(force=false){$('refresh').disabled=true;try{if(force)await api('/api/update',{});const d=await api('/api/market');state.all=d.markets.filter(Boolean).flatMap(x=>x.items).sort((a,b)=>(b.value||0)-(a.value||0));const missing=['TWSE','TPEX'].filter(m=>!d.markets.some(x=>x?.market===m));msg([...missing.map(m=>m+' 資料未取得'),...d.markets.filter(x=>x?.error).map(x=>x.market+' 暫時使用 '+x.date+' 的最後有效資料')].join(' ｜ '));suggest();marketRows();}catch(e){msg('市場更新失敗 · '+e.message)}finally{$('refresh').disabled=false}}
function suggest(){const q=$('search').value.trim();$('matches').replaceChildren(...state.all.filter(r=>(r.symbol+r.name).includes(q)).slice(0,20).map(r=>{const o=el('option');o.value=r.symbol+' '+r.name;return o}))}
$('lookup').onsubmit=e=>{e.preventDefault();let q=$('search').value.trim(),r=state.all.find(x=>x.symbol===q.split(/\s/)[0]||x.name===q)||state.all.find(x=>q&&(x.symbol+x.name).includes(q));if(!r){msg('查無此代碼或名稱，請從市場清單選取。');return}msg('');select(r.symbol,r.market,true);$('search').value='';suggest()};
$('search').oninput=suggest;$('star').onclick=async()=>{const symbol=state.symbol;try{const d=await api('/api/watch',{symbols:state.watch.includes(symbol)?state.watch.filter(x=>x!==symbol):[...state.watch,symbol]});state.watch=d.symbols;syncWatch()}catch(e){msg(e.message)}};
$('refresh').onclick=async()=>{await loadMarket(true);if(state.view==='home')showHome();else select(state.symbol,state.market)};
$('brand').onclick=e=>{e.preventDefault();showHome()};
$('tabs').onclick=e=>{if(e.target.dataset.tab)setTab(e.target.dataset.tab)};
for(const id of ['exchange','universe','filter'])$(id).oninput=()=>{state.limit=40;marketRows()};
$('more').onclick=()=>{state.limit+=40;marketRows()};
setupChart();const initial=location.hash.match(/^#(TWSE|TPEX):([A-Z0-9]{4,6})$/);
(async()=>{await loadMarket();if(initial)select(initial[2],initial[1]);else showHome();setTab('finance');try{state.watch=(await api('/api/watch')).symbols;state.watchOK=true;syncWatch()}catch{}})();
setInterval(async()=>{if(!document.hidden){await loadMarket();if(state.view==='home')showHome();else select(state.symbol,state.market)}},300000);

function refreshQuote(){
  guarded('/api/quote'+params(),renderQuote,m=>{$('depth').textContent='五檔暫無資料 · '+m});
}
function renderQuote(d){
  state.quote=d;
  const depth=$('depth');depth.replaceChildren();
  if(d.error)depth.append(el('p','官方行情更新狀態 · '+d.error,'hint'));
  depth.append(link('證交所基本市況報導 ↗',d.source_url));
  if(!d.price)return;
  const timestamp=d.date+' '+d.time;
  depth.append(el('small','　成交 '+timestamp+' · 快照取得 '+tw(d.fetched_at)));
  const bid=d.bids||[],ask=d.asks||[],count=Math.max(bid.length,ask.length);
  if(count)depth.append(table(['買量（張）','委買','委賣','賣量（張）'],Array.from({length:count},(_,i)=>[fmt(bid[i]?.lots),fmt(bid[i]?.price),fmt(ask[i]?.price),fmt(ask[i]?.lots)])));
  const rows=state.history?.rows||[],cutoff=[rows.at(-1)?.date,state.instrument?.date].filter(Boolean).sort().at(-1);
  if(cutoff&&d.date<cutoff)return;
  $('price').textContent=fmt(d.price);$('move').textContent=signedPct(d.change_pct);$('move').className=d.change_pct>0?'up':d.change_pct<0?'dn':'';
  $('asof').textContent='證交所最近成交 · '+timestamp+(d.error?' · 快取':'');
  const baseline=rows.filter(x=>x.date<d.date).slice(-19);
  if(baseline.length!==19)return;
  const p=[...baseline.map(x=>x.close),d.price];
  const avg=n=>p.slice(-n).reduce((sum,v)=>sum+v,0)/n,ma20=avg(20),ma5=avg(5);
  $('current').textContent=d.price>ma20&&ma5>ma20?'動能偏多':d.price<ma20&&ma5<ma20?'動能偏空':'動能中性';
  $('currentdate').textContent=timestamp+' · 成交價與 MA5／20';
}
window.addEventListener('resize',()=>{if(state.view==='home'&&state.home)drawIndex(state.home.index)});
setInterval(()=>{if(!document.hidden&&state.view==='stock')refreshQuote()},60000);
