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
const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
const id=ids.find(i=>i.endsWith('primary-opens-and-closes')); let shown=0;
for(const wait of [700,4000]){ let errs=0, when=[]; const missing=new Set();
 for(let k=0;k<20;k++){ const p=await b.newPage(); let nav='idle';
  p.on('pageerror',e=>{errs++;when.push(nav); if(shown++<2)console.log(e.name,e.message,(e.stack||'').slice(0,700))});
  p.on('response',r=>{if(r.status()===404)missing.add(new URL(r.url()).pathname)});
  for(const w of [390]){ await p.setViewportSize({width:w,height:800}); nav='during goto '+w;
   await p.goto(`http://localhost:${port}/iframe.html?id=${id}&viewMode=story&globals=theme:light`);
   await p.waitForSelector('#storybook-root :is(button,a)',{timeout:20000}); nav='idle'; await p.waitForTimeout(wait);} nav='closing'; await p.close(); }
 console.log('wait',wait,'loads 20 errors',errs,when.join('|'),'404:',[...missing].join(',')); }
await b.close(); srv.close();