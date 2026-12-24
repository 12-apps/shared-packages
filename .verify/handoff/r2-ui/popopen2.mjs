import {launch,open} from './lib.mjs';import {spawnSync} from 'child_process';const b=await launch();
const S=[['notice',['Adicionar']]];
for(const[s,names]of S)for(const w of[320,390,1280,1920])for(const theme of['light','dark'])for(const n of names){const r={};const f={};
for(const h of['base','head']){const c=await b.newContext({viewport:{width:w,height:w<500?700:800},hasTouch:true,reducedMotion:'reduce'});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text().slice(0,120)));
// stop the play from acting: block events until it gave up
await p.goto(`http://127.0.0.1:${h==='base'?7472:7471}/iframe.html?id=overlays-popover-native--${s}&viewMode=story&globals=theme:${theme}`);await p.getByText(n).first().waitFor();await p.waitForTimeout(2500);
if(s==='notice'){await p.getByText('Recomeçar').click();await p.waitForTimeout(200)}
await p.getByText(n).first().click();if(s==='notice'){await p.waitForTimeout(150);await p.getByText(n).first().click()}await p.waitForTimeout(500);
r[h]=await p.evaluate(()=>[...document.querySelectorAll('[data-testid=popover-content-paper]')].filter(x=>{let e=x;while(e){if(getComputedStyle(e).opacity==='0')return false;e=e.parentElement}return true}).map(x=>{const q=x.getBoundingClientRect();return[q.left,q.top,q.width,q.height].map(v=>+v.toFixed(1)).join(',')}).join('|'));
r[h]+=errs.length?' ERR '+errs[0]:'';f[h]=`cmp/open-${s}-${n.replace(' ','')}-${w}-${theme}-${h}.png`;await p.screenshot({path:f[h],animations:'disabled'});await c.close()}
const d=spawnSync('compare',['-metric','AE',f.base,f.head,'null:'],{encoding:'utf8'}).stderr.trim();console.log(r.base===r.head&&r.head?'same':'DIFF',s,n,w,theme,'px',d,r.head,r.base===r.head?'':r.base)}
await b.close();
const b2=await launch();for(const h of['base','head'])for(const pre of[12,40])for(const w of[390,1280]){const p=await open(b2,h,'rev-scratch--modals',{args:`kind:plain;start:!true;pre:${pre}`,w,h:800});await p.waitForTimeout(700);console.log('plain mount',h,pre,w,await p.evaluate(()=>[...document.querySelectorAll('[data-testid=popover-content]')].map(x=>{const q=x.querySelector('[data-testid=popover-content-paper]').getBoundingClientRect();return getComputedStyle(x).opacity+' '+[q.left,q.top,q.width,q.height].map(Math.round)+' z'+getComputedStyle(x).zIndex}).join('|')),p.errs.length);await p.done()}await b2.close();
