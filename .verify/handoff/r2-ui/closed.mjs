import {launch,URLS} from './lib.mjs';const b=await launch();
for(const s of ['notice-in-dialog','notice-in-sheet','notice-in-usable-modal','notice-in-stacked-modal','notice-in-a-scrolled-dialog','notice-in-a-scrolled-usable-modal'])for(const w of[320,390,1280,1920])for(const th of['light','dark']){
const c=await b.newContext({viewport:{width:w,height:w<500?700:800},hasTouch:true});const p=await c.newPage();
await p.addInitScript(()=>{for(const t of['click','pointerdown','mousedown','pointerup','mouseup'])window.addEventListener(t,e=>{if(!e.isTrusted){e.stopImmediatePropagation();e.preventDefault()}},true)});
await p.goto(`${URLS.head}/iframe.html?id=overlays-popover-native-inside--${s}&viewMode=story&globals=theme:${th}`);await p.getByRole('dialog').first().waitFor();await p.waitForTimeout(900);
const r=await p.evaluate(()=>({n:document.querySelectorAll('[data-testid=popover-content-paper]').length,hs:document.scrollingElement.scrollWidth>innerWidth,btn:[...document.querySelectorAll('button,[role=button]')].map(x=>x.textContent||x.getAttribute('aria-label')).join(','),h:[...document.querySelectorAll('button,[role=button]')].map(x=>Math.round(x.getBoundingClientRect().height)).join(',')}));
console.log(s,w,th,'closed',JSON.stringify(r));await p.screenshot({path:`mat/${s}-${w}-${th}-closed.png`});await c.close()}
await b.close();
