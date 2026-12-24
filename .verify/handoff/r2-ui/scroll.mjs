import {launch,open,R} from './lib.mjs'; import fs from 'fs';
// in-page per-frame logger
export const rec=()=>{const S=globalThis.__S=[];globalThis.__stop=false;const clip=e=>{let r=e.getBoundingClientRect();let b={l:Math.max(0,r.left),t:Math.max(0,r.top),r:Math.min(innerWidth,r.right),b:Math.min(innerHeight,r.bottom)};for(let m=e.parentElement;m&&m!==document.body;m=m.parentElement){const c=getComputedStyle(m);if(c.overflowY==='visible'&&c.overflowX==='visible')continue;const q=m.getBoundingClientRect();b={l:Math.max(b.l,q.left),t:Math.max(b.t,q.top),r:Math.min(b.r,q.right),b:Math.min(b.b,q.bottom)}}return[Math.max(-999,b.r-b.l),Math.max(-999,b.b-b.t),r]};
const f=()=>{const n=document.querySelector('[data-testid=popover-content]')&&[...document.querySelectorAll('[data-testid=popover-content]')].find(x=>/O estoque/.test(x.textContent)&&!x.querySelector('[data-testid=anchor]'));const a=[...document.querySelectorAll('[data-testid=anchor]')].pop();if(n&&a){const[w,h,r]=clip(a);const p=n.querySelector('[data-testid=popover-content-paper]').getBoundingClientRect();S.push({v:w>0&&h>0,w,h,o:+getComputedStyle(n).opacity,gap:p.top-r.bottom,dx:p.left-r.left,top:p.top,bot:p.bottom,ay:r.top})}if(!globalThis.__stop)requestAnimationFrame(f)};requestAnimationFrame(f)};
// flick: hidden frames with the anchor in view on this frame AND the frames either side by >1 frame
export const read=p=>p.evaluate(()=>{const S=__S.splice(0);let wrongHid=0,wrongShown=0,runH=0,runS=0,mh=0,ms=0,flips=0,gapMax=0;S.forEach((s,i)=>{if(s.v&&s.o===0){runH++;wrongHid++;mh=Math.max(mh,runH)}else runH=0;if(!s.v&&s.o===1){runS++;wrongShown++;ms=Math.max(ms,runS)}else runS=0;if(i&&S[i-1].o!==s.o)flips++;if(s.v&&i&&Math.abs(S[i-1].ay-s.ay)<.5&&s.top>17&&s.bot<innerHeight-17)gapMax=Math.max(gapMax,Math.abs(s.gap-8))});const e=S.at(-1);return {frames:S.length,visF:S.filter(s=>s.v).length,wrongHid,maxRunHid:mh,wrongShown,maxRunShown:ms,flips,restGap:+gapMax.toFixed(1),end:e&&`${e.v?'inview':'out'} op${e.o} gap${e.gap.toFixed(0)}`}});
if(process.argv[1].endsWith('scroll.mjs')){const b=await launch();
const kinds=(process.argv[2]||'dialog,drawerbottom,drawerright,sheet,sheetside,usable,stacked,alert,popover').split(',');const sizes=[[390,700],[1280,800]];
for(const [w,h] of sizes)for(const k of kinds){const p=await open(b,'head','rev-scratch--modals',{args:`kind:${k};pre:12`,w,h});try{
 await p.getByText('Aviso',{exact:true}).last().scrollIntoViewIfNeeded();await p.getByText('Aviso',{exact:true}).last().click();await p.waitForTimeout(400);await p.evaluate(rec);await p.waitForTimeout(100);
 const box=await p.evaluate(()=>{let m=[...document.querySelectorAll('[data-testid=anchor]')].pop();while(m&&!(m.scrollHeight>m.clientHeight+20&&/auto|scroll/.test(getComputedStyle(m).overflowY)))m=m.parentElement;if(!m)return null;m.dataset.sc='1';const r=m.getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2,r.top,r.bottom,m.scrollHeight-m.clientHeight]});
 if(!box){console.log(w,k,'NO SCROLLER');continue}
 const at=await p.evaluate(()=>{const n=[...document.querySelectorAll('[data-testid=popover-content]')].find(x=>/O estoque/.test(x.textContent));return getComputedStyle(n).opacity});
 await p.screenshot({path:`shots/scroll-${k}-${w}-open.png`});await p.mouse.move(box[0],box[1]);
 // slow wheel down past, and back
 for(let i=0;i<40;i++){await p.mouse.wheel(0,20);await p.waitForTimeout(25)}await p.waitForTimeout(200);await p.screenshot({path:`shots/scroll-${k}-${w}-away.png`});const slowD=await read(p);
 for(let i=0;i<40;i++){await p.mouse.wheel(0,-20);await p.waitForTimeout(25)}await p.waitForTimeout(200);const slowU=await read(p);
 await p.mouse.wheel(0,3000);await p.waitForTimeout(250);await p.mouse.wheel(0,-3000);await p.waitForTimeout(250);const fast=await read(p);
 // real touch: drag up slowly, stop midway, continue, fling
 const T=async(ys,dt)=>{const x=box[0];await p.cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:ys[0]}]});for(const y of ys.slice(1)){await p.cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]});await p.waitForTimeout(dt)}await p.cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})};
 const y0=box[3]-20,y1=box[2]+20;const line=(a,b,n)=>Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);
 await T([...line(y0,(y0+y1)/2,15),...Array(15).fill((y0+y1)/2),...line((y0+y1)/2,y1,15)],16);await p.waitForTimeout(400);const tslow=await read(p);
 await T(line(y0,y1,4),8);await p.waitForTimeout(900);await T(line(y1,y0,4),8);await p.waitForTimeout(900);await T(line(y1,y0,4),8);await p.waitForTimeout(900);const tf=await read(p);
 await p.evaluate(()=>document.querySelector('[data-testid=anchor]').scrollIntoView({block:'center'}));await p.waitForTimeout(300);const back=await read(p);
 for(const[n,o]of Object.entries({slowD,slowU,fast,tslow,tf,back}))console.log(w,k.padEnd(12),n.padEnd(6),JSON.stringify(o));
 console.log(w,k,'errs',[...new Set(p.errs.filter(e=>!/404/.test(e)))].join('|').slice(0,200));
}catch(e){console.log(w,k,'ERR',e.message.slice(0,300))}await p.done()}await b.close();}
