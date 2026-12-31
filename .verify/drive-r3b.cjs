const { chromium } = require('/home/user/wt/sp-8028/packages/ui/node_modules/playwright');
const fs=require('fs');const out='/home/user/wt/sp-8028/.verify/r3';fs.mkdirSync(out,{recursive:true});
// text colour against every painted ancestor ground, blended layer by layer
const paint=(el)=>{const p=c=>{const m=c.match(/[\d.]+/g).map(Number);return c.startsWith('color(srgb')?[m[0]*255,m[1]*255,m[2]*255,m[3]??1]:[m[0],m[1],m[2],m[3]??1]};const L=[];for(let e=el;e;e=e.parentElement){const c=p(getComputedStyle(e).backgroundColor);if(c[3]>0)L.unshift(c);if(c[3]===1)break}
let g=[255,255,255];for(const c of L)g=[0,1,2].map(i=>Math.round(c[i]*c[3]+g[i]*(1-c[3])));const s=getComputedStyle(el),t=p(s.color);const o=[0,1,2].map(i=>t[i]*t[3]+g[i]*(1-t[3]));const l=c=>{const q=c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*q[0]+.7152*q[1]+.0722*q[2]};const a=l(o),b=l(g);return `${s.color} on rgb(${g}) ${((Math.max(a,b)+.05)/(Math.min(a,b)+.05)).toFixed(2)} opacity ${s.opacity}`};
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME});const err=new Set();
for(const build of ['main-web','r3-web'])for(const mode of ['light','dark'])for(const w of [320,390,1280,1920]){const p=await b.newPage({viewport:{width:w,height:900}});p.on('pageerror',e=>err.add(build+' '+e.message.slice(0,120)));
 const go=async id=>{await p.goto(`http://localhost:6018/${build}/iframe.html?id=${id}&viewMode=story&globals=theme:${mode}`,{waitUntil:'load'});await p.waitForFunction(()=>document.body.classList.contains('sb-show-main')&&document.querySelector('#storybook-root')?.children.length,null,{timeout:90000});await p.waitForTimeout(500)};
 const see=async(name,loc,st)=>{if(st==='hover')await loc.hover();else await p.mouse.move(0,0);await p.waitForTimeout(450);await p.screenshot({path:`${out}/${name}-${build}-${mode}-${w}-${st}.png`});console.log(name,build,mode,w,st,await loc.evaluate(paint))};
 await go('layout-settingslayout--as-links');
 const tg=p.locator('[data-testid="settings-toggle"]:visible');if(await tg.count()){await tg.click();await p.waitForTimeout(500)}
 const it=p.locator('[data-testid^="settings-item-"][aria-current]:visible').first();await it.waitFor();await see('settings',it,'rest');await see('settings',it,'hover');
 await go('layout-settingslayout-tests--drilldown-both-navigations');const c=p.locator('[data-testid^="settings-chip-"][aria-current]:visible').first();if(await c.count()){await see('section-chip',c,'rest');await see('section-chip',c,'hover')}else console.log('section-chip none',build,mode,w);
 await p.close()}
await b.close();console.log('errors',[...err])})();
