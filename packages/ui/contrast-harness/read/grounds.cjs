// grounds.cjs themes plats MR HR out.jsonl [scenes]: everything on every ground, at rest, hovered and pressed
const { chromium } = require(process.cwd() + '/node_modules/playwright'); const fs = require('fs'); const { measure } = require('./lib.cjs');
const exe = (process.env.CHROMIUM || undefined);
const [, , T, P, MR, HR, OUT, ONLY] = process.argv; const N = +(process.env.N || 5);
const url = (r, p, s, t, m) => `${process.env.BASE}/pairs-${r}-${p}/iframe.html?id=review-gr${p}--gr&viewMode=story&globals=theme:${m}&args=s:${s};t:${t}`;
const SEL = 'button,[role=button],[role=menuitem],[role=option],.MuiListItem-root,.MuiListItemButton-root,a[href],[role=link]';
(async () => { const b = await chromium.launch({ executablePath: exe }); const jobs = [];
  for (const p of P.split(',')) { const pg = await b.newPage(); await pg.goto(url(HR, p, 'names', 'def', 'light')); const names = (await pg.textContent('[data-names]')).split(','); await pg.close();
    for (const s of ONLY ? ONLY.split(',').filter((x) => names.includes(x)) : names) if (s !== 'shot') for (const t of T.split(',')) for (const m of ['light', 'dark']) for (const r of (process.env.ONLYHEAD ? [HR] : [MR, HR])) jobs.push([r, p, t, m, s]); }
  const had = new Set((process.env.SKIP||'').split(',').filter(Boolean).flatMap((f) => fs.readFileSync(f,'utf8').split('\n')).filter((l) => l.includes(' ok ')).map((l) => l.split(' ok ')[0])); for (let i = jobs.length; i--;) if (had.has(jobs[i].join())) jobs.splice(i, 1); const out = fs.createWriteStream(OUT); console.log('jobs', jobs.length);
  const run = async () => { let j; while ((j = jobs.shift())) { const [r, p, t, m, s] = j; let pg; const errs = [];
    for (let go = 0; go < 2; go++) { pg = await b.newPage({ viewport: { width: 1280, height: 2400 } }); pg.on('pageerror', (e) => errs.push(e.message.slice(0, 160))); await pg.route(/^https?:\/\/(?!127)/, (x) => x.abort());
     try {
      await pg.goto(url(r, p, s, t, m)); await pg.waitForSelector('[data-done]', { timeout: 60000, state: 'attached' });
      await pg.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation-duration:0s!important;animation-delay:0s!important}' });
      const op = await pg.$('[data-open]'); if (op) (await op.getAttribute('data-open')) === 'hover' ? await op.hover() : await op.click({ button: 'right' });
      await pg.waitForTimeout(p === 'native' ? 900 : 600);
      const rows = []; const add = (state, l) => { const n = {}; l.forEach((x) => { const k = x.kind + x.label; n[k] = (n[k] ?? 0) + 1; rows.push(JSON.stringify({ r, p, t, m, s, state, kind: x.kind, label: x.label + (n[k] > 1 ? '#' + n[k] : ''), ratio: x.ratio, ink: x.ink, bg: x.bg })); }); };
      await pg.evaluate(() => { document.body.dataset.case = 'all'; }); const h = await pg.addStyleTag({ content: '*{pointer-events:auto!important}' }); add('rest', await pg.evaluate(measure, null)); await h.evaluate((e) => e.remove());
      const list = await pg.evaluate((SEL) => { delete document.body.dataset.case; return [...document.querySelectorAll(SEL)].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 4 && !e.closest('#storybook-docs') && !e.matches('[data-open],:disabled,[aria-disabled=true]') && !e.querySelector('button,[role=button],a[href]'); }).map((e, i) => { e.dataset.ix = i; return (e.textContent.trim() || e.getAttribute('aria-label') || e.tagName).slice(0, 18); }); }, SEL);
      const seen = {}; const missed = [];
      for (const [i, name] of list.entries()) { seen[name] = (seen[name] ?? 0) + 1; const id = name + (seen[name] > 1 ? '#' + seen[name] : '');
        const at = await pg.evaluate((i) => { document.querySelectorAll('[data-case]').forEach((e) => delete e.dataset.case); const e = document.querySelector(`[data-ix="${i}"]`); if (!e) return null; e.dataset.case = 'hv'; e.scrollIntoView({ block: 'nearest' }); const q = e.getBoundingClientRect(); const x = q.left + q.width / 2, y = q.top + q.height / 2; const o = document.elementFromPoint(x, y); return o && (e.contains(o) || o.contains(e)) ? [x, y] : null; }, i);
        if (!at) { missed.push(id); continue; }
        await pg.mouse.move(...at); await pg.waitForTimeout(p === 'native' ? 40 : 25); add('hover ' + id, await pg.evaluate(measure, null));
        if (/^(Fechar|Voltar)/.test(name)) continue;
        await pg.mouse.down(); await pg.waitForTimeout(p === 'native' ? 170 : 25); add('press ' + id, await pg.evaluate(measure, null)); await pg.mouse.move(1278, 2398); await pg.mouse.up(); }
      rows.forEach((x) => out.write(x + '\n')); console.log(j.join(), 'ok', rows.length, 'controls', list.length, 'missed', missed.length, missed.join('|'), errs[0] ? 'PAGEERR ' + errs[0] : ''); await pg.close(); break;
     } catch (e) { if (go) console.log(j.join(), 'FAIL', e.message.slice(0, 160).replace(/\n/g, ' '), errs[0] ?? ''); await pg.close(); } } } };
  await Promise.all(Array.from({ length: N }, run)); out.end(); await b.close(); console.log('done'); })();
