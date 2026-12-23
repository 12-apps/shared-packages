// node meas.cjs web|native cases(csv) themes(csv): label ratio at rest/hovered/pressed, main then r4
const { chromium } = require(process.cwd() + '/node_modules/playwright');
const { measure } = require('./lib.cjs');
const CHROME = (process.env.CHROMIUM || undefined);
const V = process.env.V ? process.env.V.split(',') : ['ghost', 'text', 'outline', 'solid', 'glass', 'neutral', 'Text'];
(async () => {
  const [, , plat, cases, themes] = process.argv;
  const b = await chromium.launch({ executablePath: CHROME });
  const R = {};
  for (const r of ['main', 'r4']) for (const s of cases.split(',')) for (const t of themes.split(',')) for (const m of ['light', 'dark']) {
    const pg = await b.newPage({ viewport: { width: 1280, height: 900 } });
    const u = `${process.env.BASE}/pairs-${r === "main" ? process.argv[5] : process.argv[6]}-${plat}/iframe.html?id=review-leak--leak&viewMode=story&globals=theme:${m}&args=s:${s};t:${t}`;
    try {
      await pg.goto(u);
      await pg.waitForSelector('[data-done]', { state: 'attached' });
      await pg.waitForSelector(`[data-case="${V[0]}"]`, { timeout: 8000 });
    } catch (e) { console.log('ERR', r, s, t, m, String(e).slice(0, 120)); await pg.close(); continue; }
    await pg.waitForTimeout(500);
    for (const v of V) {
      const q = async () => {
        const o = (await pg.evaluate(measure, [v])).filter((x) => x.kind === 'text');
        return o.length ? [Math.min(...o.map((x) => x.ratio)), o[0].ink, o[0].bg] : null;
      };
      const h = (await pg.$$(`[data-case="${v}"]`)).pop();
      if (!h) continue;
      const el = (await h.$('button,[role=button]')) || h;
      await pg.mouse.move(2, 890);
      await pg.waitForTimeout(350);
      const a = [await q()];
      if (!/^(Text|badge)/.test(v)) {
        const bx = await el.boundingBox();
        await pg.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2);
        await pg.waitForTimeout(400);
        a.push(await q());
        await pg.mouse.down();
        await pg.waitForTimeout(400);
        a.push(await q());
        await pg.mouse.up();
      }
      (R[`${s} ${t} ${m} ${v}`] ??= {})[r] = a;
    }
    await pg.close();
  }
  const f = (a) => a.map((y) => (y ? y[0].toFixed(2) : '-')).join('/');
  let worse = 0;
  for (const [k, x] of Object.entries(R)) {
    if (!x.main || !x.r4) { console.log(k, 'MISSING'); continue; }
    const w = x.r4.map((y, i) => y && x.main[i] && y[0] < x.main[i][0] - 0.005 && y[0] < (k.includes('-7 ') ? 7 : 4.5) - .005);
    if (w.some(Boolean)) worse += 1;
    console.log(k.padEnd(34), f(x.main).padEnd(18), '->', f(x.r4).padEnd(18), w.some(Boolean) ? 'WORSE ' + x.r4.filter((_, i) => w[i]).map((y) => y.join(' ')).join(' ; ') : '');
  }
  console.log('worse', worse, 'of', Object.keys(R).length);
  await b.close();
})();
