import fs from 'node:fs';
fs.mkdirSync('dist/server',{recursive:true});
for(const f of ['index.js','core.js','page.js','analysis.js'])fs.copyFileSync('worker/'+f,'dist/server/'+f);
fs.mkdirSync('dist/.openai',{recursive:true});fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
