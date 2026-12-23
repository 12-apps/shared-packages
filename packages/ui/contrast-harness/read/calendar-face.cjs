// calendar-face.cjs: the Calendar's endpoint day, whose fill is on ::before, where lib.cjs reads the page instead. Ratios ignore the fill's own alpha.
const { chromium } = require(process.cwd() + '/node_modules/playwright');
const [,,MR,HR]=process.argv;const P=(c)=>{const m=c.match(/[\d.]+/g).map(Number);return m};const L=([r,g,b])=>{const f=(v)=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(r)+.7152*f(g)+.0722*f(b)};
const R=(ink,bg)=>{const a=ink[3]??1;const i=[0,1,2].map((k)=>ink[k]*a+bg[k]*(1-a));const [x,y]=[L(i),L(bg)].sort((p,q)=>q-p);return (x+.05)/(y+.05)};
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM});let n=0;const v={};
for(const s of ['new-calendar','new-calendar-range','new-calendar-selectors'])for(const t of ['def','c-7','green','green-7','translucent','translucent-7'])for(const m of ['light','dark'])for(const r of [MR,HR]){
 const pg=await b.newPage({viewport:{width:1280,height:2400}});await pg.goto(`${process.env.BASE}/pairs-${r}-web/iframe.html?id=review-grweb--gr&viewMode=story&globals=theme:${m}&args=s:${s};t:${t}`);await pg.waitForSelector('[data-done]',{state:'attached',timeout:60000});await pg.addStyleTag({content:'*,*::before,*::after{transition:none!important}'});await pg.waitForTimeout(500);
 const read=()=>pg.evaluate(()=>[...document.querySelectorAll('button.calendar-day')].map((e,i)=>{const f=getComputedStyle(e,'::before').backgroundColor;return{i,l:e.textContent.trim(),ink:getComputedStyle(e).color,f,off:e.disabled}}).filter((x)=>!/, 0\)$|transparent/.test(x.f)));
 for(const x of await read()){const o=(st,y)=>{n++;(v[[s,t,m,x.l+'@'+x.i,st]]??={})[r]=[R(P(y.ink),P(y.f)),y.ink,y.f]};o('rest',x);if(x.off)continue;
  await pg.locator('button.calendar-day').nth(x.i).hover();const h=(await read()).find((y)=>y.i===x.i);o('hover',h);await pg.mouse.move(1278,2398);}
 await pg.close();}
let lo=0,bad=0;for(const[k,o]of Object.entries(v)){const a=o[MR],h=o[HR];if(!a||!h){console.log('ONE SIDE',k);continue}if(h[0]<a[0]-.005){lo++;const need=/-7/.test(k)?7:4.5;if(h[0]<need){bad++;}}
 if(/rest/.test(k)&&/new-calendar,/.test(k)||h[0]<a[0]-.005&&h[0]<(/-7/.test(k)?7:4.5))console.log(k,a[0].toFixed(2),a[1],a[2],'->',h[0].toFixed(2),h[1],h[2])}
console.log('readings',n,'pairs',Object.keys(v).length,'lower',lo,'lower and under',bad);await b.close()})();
