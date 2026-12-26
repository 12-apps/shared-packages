import {launch,open,URLS} from './lib.mjs'; import {rec,read} from './scroll.mjs';
const st=p=>p.evaluate(()=>{const n=[...document.querySelectorAll('[data-testid=popover-content]')].find(x=>/O estoque/.test(x.textContent));if(!n)return 'none';const a=[...document.querySelectorAll('[data-testid=anchor]')].pop().getBoundingClientRect(),q=n.querySelector('[data-testid=popover-content-paper]').getBoundingClientRect();return `op${getComputedStyle(n).opacity} dx${(q.left-a.left).toFixed(1)} gap${(q.top-a.bottom).toFixed(1)} w${q.width.toFixed(0)} in${q.left>=0&&q.top>=0&&q.right<=innerWidth&&q.bottom<=innerHeight}`});
let b=await launch();
// A: anchor cases
for(const w of[390,1280])for(const k of['dialog','usable','sheetside','drawerright','stacked'])for(const nest of['v','h','zoom','zoomcss','anim']){
 for(const wh of(['zoom','zoomcss'].includes(nest)?['base','head']:['head'])){const p=await open(b,wh,'rev-scratch--modals',{args:`kind:${k};nest:${nest}`,w,h:800,theme:w===390?'light':'dark'});const out=[];try{
 await p.evaluate(()=>__notice(true));await p.waitForTimeout(400);out.push('open '+await st(p));await p.screenshot({path:`shots/anc-${k}-${nest}-${w}-${wh}.png`});
 if(nest==='v'||nest==='h'){const mv=async d=>{await p.evaluate(([n,d])=>{const e=document.querySelector('[data-testid=inner]');n==='v'?e.scrollTop=d:e.scrollLeft=d},[nest,d]);await p.waitForTimeout(250)};
  const lim=await p.evaluate(n=>{const e=document.querySelector('[data-testid=inner]').getBoundingClientRect(),a=document.querySelector('[data-testid=anchor]').getBoundingClientRect();return n==='v'?a.bottom-e.top:a.right-e.left},nest);
  await mv(lim-5);out.push('part '+await st(p));await p.screenshot({path:`shots/anc-${k}-${nest}-${w}-part.png`});await mv(lim+3);out.push('gone '+await st(p));await p.screenshot({path:`shots/anc-${k}-${nest}-${w}-gone.png`});await mv(0);out.push('back '+await st(p));}
 if(nest==='anim'){const r=await p.evaluate(async()=>{const o=[];const n=[...document.querySelectorAll('[data-testid=popover-content]')].find(x=>/O estoque/.test(x.textContent));for(let i=0;i<120;i++){await new Promise(requestAnimationFrame);const a=[...document.querySelectorAll('[data-testid=anchor]')].pop().getBoundingClientRect(),q=n.querySelector('[data-testid=popover-content-paper]').getBoundingClientRect();o.push([a.left,q.left,getComputedStyle(n).opacity,q.right])}
   let lag=0,step=0,hid=0,cl=0;o.forEach(([a,q,z,r],i)=>{if(z!=='1')hid++;const c=r>=innerWidth-17;if(c)cl++;if(i&&!c){step=Math.max(step,Math.abs(a-o[i-1][0]));lag=Math.max(lag,Math.min(Math.abs(q-a),Math.abs(q-o[i-1][0])))}});return `frames120 hidden${hid} clamped${cl} maxStep${step.toFixed(1)} offFromThisOrLastFrame${lag.toFixed(1)}`});out.push(r)}
 }catch(e){out.push('ERR '+e.message.slice(0,150))}
 const er=p.errs.filter(x=>!/404/.test(x));console.log('A',w,k,nest,wh,'|',out.join(' | '),er.length?'ERRS '+er[0].slice(0,100):'');await p.done()}}
await b.close();b=await launch();
// B: open at mount, off view / in view, and keepMounted; per-frame from load
for(const w of[390,1280])for(const k of['dialog','usable','sheet','sheetside','drawerright','stacked','plain'])for(const c of['start:!true;pre:40','start:!true','keepMounted:!true;pre:40','keepMounted:!true']){
 const x=await b.newContext({viewport:{width:w,height:800},hasTouch:true});const p=await x.newPage();const er=[];p.on('pageerror',e=>er.push('PAGE '+e.message));p.on('console',m=>['error','warning'].includes(m.type())&&!/404/.test(m.text())&&er.push(m.text().slice(0,120)));const out=[];
 await p.addInitScript(()=>{globalThis.__o=[];const f=()=>{const n=[...document.querySelectorAll('[data-testid=popover-content]')].find(x=>/O estoque/.test(x.textContent));if(n){const a=[...document.querySelectorAll('[data-testid=anchor]')].pop(),q=n.querySelector('[data-testid=popover-content-paper]')?.getBoundingClientRect();let vis=getComputedStyle(n).opacity!=='0';for(let e=n;e;e=e.parentElement){const s=getComputedStyle(e);if(s.display==='none'||s.visibility==='hidden'||s.opacity==='0')vis=false}const r=a?.getBoundingClientRect();__o.push([vis&&q?.width>0,q?Math.round(q.left-(r?.left??0)):0,q?Math.round(q.top-(r?.bottom??0)):0])}requestAnimationFrame(f)};requestAnimationFrame(f)});
 const seen=()=>p.evaluate(()=>{const o=__o.splice(0);const s=o.filter(z=>z[0]);const g=[...new Set(s.map(z=>z[1]+'/'+z[2]))];return `frames${o.length} shown${s.length} at ${g.slice(0,4).join(' ')}${g.length>4?' +'+(g.length-4):''}`});
 try{await p.goto(`${URLS.head}/iframe.html?id=rev-scratch--modals&viewMode=story&globals=theme:light&args=kind:${k};${c}`);await p.locator('[data-testid=anchor]').last().waitFor({state:'attached',timeout:15000});await p.waitForTimeout(700);out.push('mount '+await seen());
 const T=`${k}-${w}-${c.replace(/[^a-z0-9]/gi,'')}`;await p.screenshot({path:`shots/mnt-${T}.png`});
 if(/keep/.test(c)){await p.evaluate(()=>__notice(true));await p.waitForTimeout(400);out.push('open '+await seen())}
 if(/pre/.test(c)){await p.evaluate(()=>[...document.querySelectorAll('[data-testid=anchor]')].pop().scrollIntoView({block:'center'}));await p.waitForTimeout(400);out.push('scrolled to '+await seen()+' '+await st(p));await p.screenshot({path:`shots/mnt-${T}-to.png`})}
 await p.evaluate(()=>__notice(false));await p.waitForTimeout(300);await seen();await p.waitForTimeout(100);out.push('closed '+await seen());
 }catch(e){out.push('ERR '+e.message.slice(0,150))}
 console.log('B',w,k,c,'|',out.join(' | '),er.length?'ERRS '+er[0]:'');await x.close()}
await b.close();
