// node shots.mjs <static dir> <out dir> <prefix> <story,story|bars> [widths] [modes]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright';
const [dir, out, prefix, which, widths='320,390,1280,1920', modes='light,dark'] = process.argv.slice(2);
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{const f=path.join(dir,decodeURIComponent(q.url.split('?')[0]).replace(/\/$/,'/index.html'));fs.readFile(f,(e,b)=>{if(e){r.writeHead(404).end();return}r.writeHead(200,{'content-type':T[path.extname(f)]??'application/octet-stream'}).end(b)})}).listen(0);
await new Promise(r=>srv.once('listening',r)); const port=srv.address().port;
const idx=JSON.parse(fs.readFileSync(path.join(dir,'index.json'),'utf8')).entries;
let ids=Object.values(idx).filter(e=>e.type==='story'&&!e.tags?.includes(prefix.startsWith('native')?'native-skip':'-')).map(e=>e.id);
if(which!=='all') ids=ids.filter(i=>which.split(',').some(w=>i.endsWith('--'+w)));
const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'}); let n=0;
for(const id of ids) for(const m of modes.split(',')) { const p=await b.newPage();
  p.on('pageerror',e=>console.log('PAGEERROR',id,e.message.slice(0,200)));
  p.on('console',c=>{if(c.type()==='error')console.log('CONSOLE',id,c.text().slice(0,250))});
  for(const w of widths.split(',').map(Number)){ const h=w<600?(w===320?568:844):w===1280?800:1080;
  await p.setViewportSize({width:w,height:h});
  await p.goto(`http://localhost:${port}/iframe.html?id=${id}&viewMode=story&globals=theme:${m}`);
  await p.waitForSelector('[data-testid="section-nav"], button',{timeout:20000}).catch(()=>console.log('NO NAV',id));
  await p.waitForTimeout(700);
  const d=path.join(out,`${prefix}-${id.replace(/^navigation-sectionnav-?-?/,'')}`); fs.mkdirSync(d,{recursive:true});
  await p.screenshot({path:path.join(d,`${m}-${w}-${w}x${h}.png`)}); n++; } await p.close(); }
await b.close(); srv.close(); console.log('shots',n,'stories',ids.length);
