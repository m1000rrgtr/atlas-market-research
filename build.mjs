import fs from 'node:fs';
const read = f => fs.readFileSync(f,'utf8');
const html = read('web/index.html').replace('/* STYLE */',()=>read('web/style.css')).replace('/* SCRIPT */',()=>read('web/technical.js').replace(/^export /gm,'')+'\n'+read('web/chart.js')+'\n'+read('web/app.js'));
fs.mkdirSync('dist/server',{recursive:true});
for(const f of fs.readdirSync('worker').filter(x=>x.endsWith('.js')&&x!=='page.js')) fs.copyFileSync('worker/'+f,'dist/server/'+f);
const page = 'export const HTML='+JSON.stringify(html)+';\n';
for(const path of ['worker/page.js','dist/server/page.js']) fs.writeFileSync(path,page);
fs.mkdirSync('dist/.openai',{recursive:true});
fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
