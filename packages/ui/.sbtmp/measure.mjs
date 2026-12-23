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
for(const id of ids) for(const m of ['light','dark']){const p=await b.newPage({viewport:{width:390,height:844}});
 const errs=[];p.on('console',c=>{if(c.type()==='error'&&!/404/.test(c.text()))errs.push(c.text().slice(0,200))});p.on('pageerror',e=>errs.push(e.message));
 await p.goto(`http://localhost:${port}/iframe.html?id=${id}&viewMode=story&globals=theme:${m}`);await p.waitForSelector('#storybook-root :is(button,a)',{timeout:60000});await p.waitForTimeout(700);
 const r=await p.evaluate(()=>{const P=s=>{const a=s.match(/[\d.]+/g).map(Number);return a.length<4?[...a.slice(0,3),1]:a};
  const over=(f,g)=>[0,1,2].map(i=>f[i]*f[3]+g[i]*(1-f[3]));const L=c=>{const v=c.map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]};
  const bg=e=>{const st=[];for(;e;e=e.parentElement){const c=P(getComputedStyle(e).backgroundColor);if(c[3]>0){st.push(c);if(c[3]===1)break}}let o=[255,255,255];for(const c of st.reverse())o=over(c,o);return o};
  const root=document.querySelector('#storybook-root');const btn=[...root.querySelectorAll('button,a')].map(e=>{const q=e.getBoundingClientRect();return `${Math.round(q.width)}x${Math.round(q.height)}`});
  const tx=[];const w=document.createTreeWalker(root,4);while(w.nextNode()){const e=w.currentNode.parentElement;const t=w.currentNode.data.trim();const q=e.getBoundingClientRect();if(!t||q.width<3)continue;const g=bg(e);const f=over(P(getComputedStyle(e).color),g);const a=L(f),c=L(g);const off=e.closest('[aria-disabled=true]')?'(off)':'';tx.push(`${t}${off}=${((Math.max(a,c)+.05)/(Math.min(a,c)+.05)).toFixed(2)}`)}
  return btn.join(' ')+' | '+tx.join(', ')});
 console.log(`${prefix} ${m} ${id.replace(/.*--/,'')} | ${r}${errs.length?' ERR '+errs.join(';'):''}`);await p.close()}
await b.close();srv.close();
