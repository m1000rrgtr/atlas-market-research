import {getHeadlines} from './headlines.js';
import {getHome} from './home.js';
import {loadMarket} from './market.js';
import {getQuote} from './quote.js';
import {normalizeBar} from './bars.js';
import {getCompanyContext,mergeFilings} from './events.js';
import {getFlows} from './flows.js';
import {estimate,financialSummary} from './analysis.js';
import {urls,normalize,num,research} from './core.js';
import {HTML} from './page.js';
const masters={TWSE:'https://openapi.twse.com.tw/v1/opendata/t187ap03_L',TPEX:'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O'};
const json=(x,s=200)=>Response.json(x,{status:s,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
async function get(env,key){const o=await env.BUCKET.get(key);return o?o.json():null;}
async function put(env,key,x){await env.BUCKET.put(key,JSON.stringify(x),{httpMetadata:{contentType:'application/json'}});}
async function remote(url){
  const attempt=async target=>{
    const timeout=target.includes('/afterTrading/dailyQuotes')?35000:12000;
    const r=await fetch(target,{signal:AbortSignal.timeout(timeout),headers:{'User-Agent':'ATLAS-personal-research/0.2'}});
    if(!r.ok)throw Error('來源 HTTP '+r.status);
    return r;
  };
  if(!url.startsWith('https://www.tpex.org.tw/openapi/'))return attempt(url);
  try{return await attempt(url);}
  catch{try{return await attempt(url+'?response=json');}catch{throw Error('櫃買中心暫未回應，請稍後查閱。');}}
}
let updating=null;
async function update(env){if(updating)return updating;updating=(async()=>{const result={};for(const market of ['TWSE','TPEX']){const old=await get(env,market);if(old&&Date.now()-Date.parse(old.fetched_at)<1800000&&!old.error){result[market]='cached';continue;}try{let master=await get(env,'master/'+market);try{const rows=await remote(masters[market]).then(r=>r.json());if(!Array.isArray(rows)||!rows.length)throw Error('公司主檔格式異常');master={rows,fetched_at:new Date().toISOString()};await put(env,'master/'+market,master);}catch(e){if(!master?.rows?.length)throw e;}const loaded=await loadMarket(market,master.rows,remote,urls);const data={...loaded,fetched_at:new Date().toISOString(),market,error:null};await put(env,'archive/'+market+'/'+data.date+'.json',data);await put(env,market,data);result[market]='updated';}catch(e){result[market]=String(e.message);if(old)await put(env,market,{...old,error:result[market],last_attempt:new Date().toISOString()});}}
try{const text=await (await remote('https://www.federalreserve.gov/feeds/press_all.xml')).text();const clean=s=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').trim();const items=[...text.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0,20).map(x=>{const field=k=>clean(x[1].match(new RegExp('<'+k+'>([\\s\\S]*?)</'+k+'>'))?.[1]||'');return {title:field('title'),url:field('link'),published:field('pubDate'),source:'Federal Reserve',evidence:'官方第一手公告；影響方向尚待驗證'};}).filter(x=>x.title&&x.url.startsWith('https://www.federalreserve.gov/'));if(!items.length)throw Error('RSS 格式異常');await put(env,'news',{items,fetched_at:new Date().toISOString()});}catch(e){result.news=String(e.message);const old=await get(env,'news');if(old)await put(env,'news',{...old,error:result.news});}await Promise.allSettled([getCompanyContext('2330','TWSE',env,remote), getCompanyContext('6187','TPEX',env,remote)]);await put(env,'status',{checked_at:new Date().toISOString(),result});return result;})().finally(()=>updating=null);return updating;}
export default {async fetch(req,env,ctx){const u=new URL(req.url);try{if(req.method==='POST'&&req.headers.get('Origin')&&req.headers.get('Origin')!==u.origin)return json({error:'不允許跨站寫入'},403);
if(u.pathname==='/api/filings/import'&&req.method==='POST'){
  const batch=await req.json();
  if(!['TWSE','TPEX'].includes(batch.market)||!Array.isArray(batch.rows)||batch.rows.length>15000)return json({error:'公告批次無效'},400);
  const key='filings/v2/'+batch.market,now=Date.now(),prior=await get(env,key);
  const data={...mergeFilings(batch.market,batch.rows,prior,now),fetched_at:new Date(now).toISOString(),error:null};
  await put(env,key,data);
  return json({market:batch.market,count:data.entries.length});
}
if(u.pathname==='/api/ingest'){if(req.method!=='POST')return json({error:'POST required'},405);if(Number(req.headers.get('content-length')||0)>10000000)return json({error:'Payload too large'},413);const x=await req.json();if(!['TWSE','TPEX'].includes(x.market)||!Array.isArray(x.master)||!x.master.length)return json({error:'Invalid batch'},400);await put(env,'master/'+x.market,{rows:x.master,fetched_at:new Date().toISOString()});const data={...normalize(x.rows,x.market,x.master),market:x.market,source:urls[x.market],fetched_at:new Date().toISOString(),error:null};await put(env,'archive/'+x.market+'/'+data.date+'.json',data);await put(env,x.market,data);return json({market:x.market,date:data.date,count:data.items.length,rejected:data.rejected});}
if(u.pathname==='/api/update'){if(req.method!=='POST')return json({error:'POST required'},405);return json(await update(env));}
if(u.pathname==='/api/market'){const data=await Promise.all(['TWSE','TPEX'].map(k=>get(env,k)));if(data.every(x=>!x)){await update(env);return json({markets:await Promise.all(['TWSE','TPEX'].map(k=>get(env,k))),status:await get(env,'status')});}if(data.some(x=>!x||Date.now()-Date.parse(x.fetched_at)>1800000))ctx.waitUntil(update(env));return json({markets:data,status:await get(env,'status')});}
if(u.pathname==='/api/home'){const markets=await Promise.all(['TWSE','TPEX'].map(k=>get(env,k)));if(markets.every(x=>!x))await update(env);return json(await getHome(markets.some(Boolean)?markets:await Promise.all(['TWSE','TPEX'].map(k=>get(env,k))),env,remote));}
if(u.pathname==='/api/news')return json(await get(env,'news')||{items:[],error:'尚未取得公告'});
if(u.pathname==='/api/history'){const symbol=u.searchParams.get('symbol')||'2330';if(!/^[0-9A-Z]{4,6}$/.test(symbol))return json({error:'無效代碼'},400);let data=await get(env,'bars-v1/'+symbol);if(!data||Date.now()-Date.parse(data.fetched_at)>1800000){const end=new Date().toISOString().slice(0,10),start=new Date(Date.now()-1095*86400000).toISOString().slice(0,10);const url='https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockPrice&data_id='+symbol+'&start_date='+start+'&end_date='+end;try{const raw=await (await remote(url)).json();if(raw.status!==200||!Array.isArray(raw.data))throw Error('歷史來源未提供資料或已達免費額度');const seen=new Set();const rows=raw.data.map(r=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||seen.has(r.date)||String(r.stock_id)!==symbol)throw Error('歷史日期或標的驗證失敗');seen.add(r.date);return normalizeBar(r,symbol);}).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date));if(!rows.length)throw Error('沒有有效歷史資料');data={rows,fetched_at:new Date().toISOString(),source:'FinMind TaiwanStockPrice',source_url:'https://finmind.github.io/tutor/TaiwanMarket/Technical/',basis:'未除權息還原'};await put(env,'bars-v1/'+symbol,data);}catch(e){if(!data)throw e;data={...data,error:String(e.message)};}}const h=Number(u.searchParams.get('h')||5);if(![1,5,21,63,252].includes(h))return json({error:'無效研究區間'},400);return json({...data,symbol,horizon:h,study:research(data.rows,h),forecast:estimate(data.rows,h),outlooks:[1,5,21,63,252].map(n=>{const f=estimate(data.rows,n);delete f.evaluations;return f})});}
if(['/api/events','/api/flows','/api/quote','/api/headlines'].includes(u.pathname)){
  const symbol=u.searchParams.get('symbol'), market=u.searchParams.get('market');
  if(!/^[A-Z0-9]{4,6}$/.test(symbol||'')||!['TWSE','TPEX'].includes(market))return json({error:'請提供有效市場與代碼'},400);
  const adapter=u.pathname==='/api/events'?getCompanyContext:u.pathname==='/api/quote'?getQuote:u.pathname==='/api/headlines'?getHeadlines:getFlows;
  return json(await adapter(symbol,market,env,remote));
}
if(u.pathname==='/api/company'){const symbol=u.searchParams.get('symbol')||'';const market=u.searchParams.get('market')==='TPEX'?'TPEX':'TWSE';if(!/^[0-9A-Z]{4,6}$/.test(symbol))return json({error:'無效代碼'},400);let profile=await get(env,'master/'+market);let profile_error=null;if(!profile||Date.now()-Date.parse(profile.fetched_at)>86400000){try{const rows=await (await remote(masters[market])).json();if(!Array.isArray(rows))throw Error('主檔格式異常');profile={rows,fetched_at:new Date().toISOString()};await put(env,'master/'+market,profile);}catch(e){profile_error=e.message;}}const company=profile?.rows.find(r=>String(r['公司代號']||r.SecuritiesCompanyCode)===symbol)||null;let fin=await get(env,'financial/'+symbol);let finance_error=null;if(!fin||Date.now()-Date.parse(fin.fetched_at)>86400000){try{const raw=await (await remote('https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockFinancialStatements&data_id='+symbol+'&start_date='+new Date(Date.now()-1095*86400000).toISOString().slice(0,10))).json();if(raw.status!==200)throw Error('財報來源未提供資料或已達額度');const rows=financialSummary(raw.data,symbol);if(!rows.length)throw Error('沒有公司財報，基金等商品不適用');fin={rows,fetched_at:new Date().toISOString(),source:'FinMind / TaiwanStockFinancialStatements',source_url:'https://finmind.github.io/tutor/TaiwanMarket/Fundamental/'};await put(env,'financial/'+symbol,fin);}catch(e){finance_error=e.message;}}return json({symbol,market,company,profile_source:masters[market],profile_fetched_at:profile?.fetched_at,profile_error,financial:fin,finance_error});}
if(u.pathname==='/api/watch'){const id=req.headers.get('oai-authenticated-user-id');if(!id)return json({error:'需要登入'},401);const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id)))].map(x=>x.toString(16).padStart(2,'0')).join('');const key='watch/'+digest;if(req.method==='POST'){const x=await req.json();if(!Array.isArray(x.symbols)||x.symbols.length>50||x.symbols.some(s=>!/^([0-9A-Z]{4,6})$/.test(s)))return json({error:'清單格式錯誤'},400);await put(env,key,{symbols:[...new Set(x.symbols)]});}return json(await get(env,key)||{symbols:['2330','0050','6187']});}
if(u.pathname.startsWith('/api/'))return json({error:'找不到 API'},404);return new Response(HTML,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'}});
}catch(e){return json({error:String(e.message),available:false},503);}}};
