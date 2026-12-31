const { chromium } = require('/home/user/wt/sp-8028/packages/ui/node_modules/playwright');
const out='/home/user/wt/sp-8028/.verify/r2';
const paint=(el)=>{const s=getComputedStyle(el);const p=c=>{const m=c.match(/[\d.]+/g).map(Number);return[m[0],m[1],m[2],m[3]??1]};const f=p(s.backgroundColor),t=p(s.color);const o=[0,1,2].map(i=>t[i]*t[3]+f[i]*(1-t[3]));const l=c=>{const q=c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*q[0]+.7152*q[1]+.0722*q[2]};const a=l(o),b=l(f);return `${s.color} on ${s.backgroundColor} ${((Math.max(a,b)+.05)/(Math.min(a,b)+.05)).toFixed(2)}`};
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME});const err=new Set();
for(const build of ['main-web','r2-web'])for(const mode of ['light','dark'])for(const w of [320,390,1280,1920]){const p=await b.newPage({viewport:{width:w,height:900}});p.on('pageerror',e=>err.add(build+' '+e.message.slice(0,120)));
 const go=async id=>{await p.goto(`http://localhost:6018/${build}/iframe.html?id=${id}&viewMode=story&globals=theme:${mode}`,{waitUntil:'load'});await p.waitForFunction(()=>document.body.classList.contains('sb-show-main')&&document.querySelector('#storybook-root')?.children.length,null,{timeout:90000});await p.waitForTimeout(500)};
 const see=async(name,loc,n)=>{for(const st of ['rest','hover']){if(st==='hover')await loc.hover();else await p.mouse.move(0,0);await p.waitForTimeout(500);await p.screenshot({path:`${out}/${name}-${build}-${mode}-${w}-${st}.png`});console.log(name,build,mode,w,st,await loc.evaluate(paint))}};
 await go('navigation-stepper--non-linear');
 const h=await p.evaluateHandle(()=>[...document.querySelectorAll('#storybook-root *')].find(e=>{const s=getComputedStyle(e);return s.borderRadius==='50%'&&s.cursor==='pointer'&&s.backgroundColor!=='rgba(0, 0, 0, 0)'}));
 const el=h.asElement();if(el)await see('stepper',el);else console.log('stepper circle not found',build,mode,w);
 await go('layout-scrollarea--with-scroll-to-top');
 await p.evaluate(()=>{for(const e of document.querySelectorAll('#storybook-root *'))if(e.scrollHeight>e.clientHeight+60&&/auto|scroll/.test(getComputedStyle(e).overflowY)){e.scrollTop=300}});await p.waitForTimeout(600);
 const f=p.locator('.MuiFab-root').first();if(await f.count())await see('scroll',f);else console.log('fab not found',build,mode,w);
 await p.close()}
await b.close();console.log('errors',[...err])})();
