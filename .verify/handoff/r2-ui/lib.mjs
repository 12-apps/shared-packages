import { createRequire } from 'module'; import fs from 'fs';
export const R='/tmp/claude-0/s/872825280707/scratchpad/agent-d19/r2-ui';
const { chromium } = createRequire('/tmp/claude-0/s/872825280707/scratchpad/agent-d19/r2-ui/checkout/')('/tmp/claude-0/s/872825280707/scratchpad/agent-d19/r2-ui/checkout/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
export const URLS={ head:'http://127.0.0.1:7471', base:'http://127.0.0.1:7472' };
export const launch=()=>chromium.launch({executablePath:'/opt/pw-browsers/chromium'});
export async function open(b, which, id, {w=1280,h=800,theme='light',args='',touch=true}={}) {
  const c=await b.newContext({viewport:{width:w,height:h},hasTouch:touch,deviceScaleFactor:1}); const p=await c.newPage();
  p.errs=[]; p.on('console',m=>{ if(['error','warning'].includes(m.type())) p.errs.push(m.text().slice(0,300)); }); p.on('pageerror',e=>p.errs.push('PAGEERR '+e.message.slice(0,300)));
  await p.goto(`${URLS[which]}/iframe.html?id=${id}&viewMode=story&globals=theme:${theme}${args?`&args=${args}`:''}`); await p.waitForFunction(()=>document.querySelector('#storybook-root')?.childElementCount>0||document.querySelector('[role=dialog]'),null,{timeout:20000}); await p.waitForTimeout(350);
  p.cdp=await c.newCDPSession(p); p.done=()=>c.close(); return p;
}
export const log=p=>p.evaluate(()=>globalThis.__log.splice(0));
