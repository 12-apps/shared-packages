const { chromium } = require(process.cwd() + '/node_modules/playwright'); const fs = require('fs'); const { measure } = require('./lib.cjs');
const A = __dirname; const exe = (process.env.CHROMIUM || undefined);
const url = (r,p,t,m) => { const [s,a] = t.split(':'); const own = { mine: 'mine'+p+'--mine', nb: 'mine'+p+'--nb', fl: 'mine'+p+'--fl', lk: 'lk--lk', av: 'av--av', msd: 'msd--msd', fill: 'leak--leak', page: 'leak--leak' }[s]; const args = [s==='fill'||s==='page'?'s:'+s:'', a?'t:'+a:''].filter(Boolean).join(';'); return `${process.env.BASE}/pairs-${r}-${p}/iframe.html?id=review-${own||p+'--'+s}&viewMode=story&globals=theme:${m}${args?'&args='+args:''}`; };
(async () => { const b = await chromium.launch({ executablePath: exe }); const jobs = [];
  const T = (process.argv[2] || 'def,c-7,c-3,lime,navy,grey,translucent,green,red,blue').split(','); const P = (process.argv[3] || 'web,native').split(','); const R = (process.argv[4] || 'r4,main').split(',');
  for (const t of T) for (const m of ['light','dark']) for (const r of R) for (const p of P) { if (p==='native' && (/^t[dgrb]($|-)/.test(t)||t==='plain'||/^av/.test(t))) continue; if (p==='web' && /^msd/.test(t)) continue; jobs.push([r,p,t,m]); }
  const out = fs.createWriteStream(process.argv[5]);
  const run = async () => { let j; while ((j = jobs.shift())) { const [r,p,t,m] = j; const pg = await b.newPage({ viewport: { width: 1280, height: 6000 } }); const errs = []; pg.on('pageerror', (e) => errs.push(e.message.slice(0,200)));
    try { await pg.goto(url(r,p,t,m)); await pg.waitForSelector('[data-done]', { timeout: 60000, state: 'attached' }); await pg.waitForTimeout(800); const H=await pg.evaluate(()=>document.documentElement.scrollHeight); if(H>6000){await pg.setViewportSize({width:1280,height:Math.min(H,16000)});await pg.waitForTimeout(300);}
      await pg.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation-duration:0s!important}' });
      const w = (state, rows) => rows.forEach((x) => out.write(JSON.stringify({ r, p, t, m, state, ...x }) + '\n'));
      const h = await pg.addStyleTag({ content: '*{pointer-events:auto!important}' }); w('rest', await pg.evaluate(measure, null)); await h.evaluate((e) => e.remove());
      const de = await pg.$$eval('[data-err]', (e) => e.map((x) => x.textContent)); if (de.length) console.log(j.join(), 'ERR', de.join(' | '));
      const ids = await pg.$$eval('[data-case]', (e) => e.map((x) => x.dataset.case));
      for (const id of ids) { if (/disabled|loading|^Badge\/(?!.*close)|^Checkbox|^Switch\/(?!label|default\/primary)/.test(id)) continue;
        const tg = await pg.evaluate((id) => { const k = document.querySelector(`[data-case="${id}"]`); document.querySelectorAll('[data-tg]').forEach((e) => e.removeAttribute('data-tg')); const pts = [];
          const sel = k.querySelector((id.startsWith('NB/settings') ? '[aria-current],' : '') + '.Mui-selected,[aria-selected=true],[aria-pressed=true],[role=radio][aria-checked=true]'); const first = k.querySelector('button,[role=button],.MuiChip-root,[role=menuitem],[role=switch],[tabindex]') || k.firstElementChild; if (!first) return [];
          const e = sel || first; const f = (e, n) => { const r = e.getBoundingClientRect(); if (r.width) pts.push([n, r.left + Math.min(12, r.width/3), r.top + r.height/2]); }; f(e, 'hover');
          const others = [...k.querySelectorAll('button,[role=tab],[role=button],[role=radio],label')].filter((o) => o !== e && !o.contains(e) && !e.contains(o)); if (others[0] && /^(Tabs|Pagination|ToggleGroup|RadioGroup|EmptyState|NB)/.test(id)) f(others[0], 'hover-other');
          const x = k.querySelector('.MuiChip-deleteIcon,[aria-label^="Remover"],[aria-label^="Fechar"]'); if (x) { const r = x.getBoundingClientRect(); if (r.width) pts.push(['hover-x', r.left + r.width/2, r.top + r.height/2]); } return pts; }, id);
        for (const [n, x, y] of tg) { await pg.mouse.move(x, y); await pg.waitForTimeout(25); w(n, await pg.evaluate(measure, [id]));
          if (n !== 'hover-x' && n !== 'hover-other' && !/^(Tabs|Pagination|ToggleGroup|RadioGroup|Switch)/.test(id)) { await pg.mouse.down(); await pg.waitForTimeout(p === 'native' ? 170 : 25); w('press', await pg.evaluate(measure, [id])); await pg.mouse.up(); }
          else if (n !== 'hover-x' && p === 'native') { await pg.mouse.down(); await pg.waitForTimeout(170); w(n === 'hover' ? 'press' : 'press-other', await pg.evaluate(measure, [id])); await pg.mouse.move(2, 2); await pg.mouse.up(); } }
      }
      await pg.mouse.move(2,2);
      console.log(j.join(),'ok'); if (errs.length) console.log(j.join(), errs[0]);
    } catch (e) { console.log(j.join(), 'FAIL', e.message.slice(0,200), errs[0]); } await pg.close(); } };
  await Promise.all([run(),run(),run()]); out.end(); await b.close(); console.log('done'); })();
