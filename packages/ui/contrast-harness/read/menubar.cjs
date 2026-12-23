const { chromium } = require(process.cwd() + '/node_modules/playwright');
const exe = (process.env.CHROMIUM || undefined);
const L = (c) => { const f = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const P = (s) => { const n = s.match(/[\d.]+/g).map(Number); return [n[0], n[1], n[2], n[3] ?? 1]; };
const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const dump={};
const read = (e) => {
  const g = (x) => getComputedStyle(x); const bg = g(e.closest('[role=toolbar]')); const s = g(e);
  const none = s.borderTopWidth === '0px' || s.borderTopStyle === 'none';
  return { ink: s.color, fill: s.backgroundColor, border: none ? null : s.borderTopColor, op: s.opacity, bgi: s.backgroundImage,
    words: [...e.querySelectorAll('*')].filter((x) => x.textContent.trim() || x.tagName === 'svg').map((x) => g(x).color),
    bar: bg.backgroundImage !== 'none' ? bg.backgroundImage.match(/rgba?\([^)]*\)/g) : [bg.backgroundColor] };
};
(async () => {
  const b = await chromium.launch({ executablePath: exe }); const low = {}; let n = 0;
  for (const t of process.argv[2].split(',')) for (const m of ['light', 'dark']) {
    const pg = await b.newPage({ viewport: { width: 1280, height: 4000 } });
    await pg.goto(`${process.env.BASE}/pairs-${process.argv[3]}-web/iframe.html?id=review-mineweb--mb&viewMode=story&globals=theme:${m}&args=t:${t}`);
    await pg.waitForSelector('[data-done]', { state: 'attached' }); await pg.addStyleTag({ content: '*{transition:none!important}' }); await pg.waitForTimeout(500);
    const min = {};
    for (const bar of await pg.$$('[data-bar]')) {
      const id = await bar.getAttribute('data-bar');
      for (const [i, el] of (await bar.$$('button')).slice(5, 7).entries()) for (const st of ['rest', 'focus', 'hover', 'press']) {
        if (st === 'rest') { await pg.mouse.move(1270, 3999); await el.evaluate((e) => e.blur()); }
        if (st === 'focus') await el.focus();
        if (st === 'hover') { await el.evaluate((e) => e.blur()); await el.hover(); }
        if (st === 'press') { await pg.mouse.down(); await pg.waitForTimeout(30); }
        const r = await el.evaluate(read);
        if (st === 'press') { await pg.mouse.move(1270, 3999); await pg.mouse.up(); }
        for (const g of r.bar.map(P)) {
          const f = P(r.fill); const on = [0, 1, 2].map((k) => f[k] * f[3] + g[k] * (1 - f[3]));
          const w = Math.min(...[r.ink, ...r.words].map((c) => cr(P(c), on))); const bd = r.border ? cr(P(r.border), g) : 99; n++;
          dump[[t, m, id, i ? 'stated' : 'solid', st].join(' ')] = Math.min(dump[[t, m, id, i ? 'stated' : 'solid', st].join(' ')] ?? 99, w); min[st] = Math.min(min[st] ?? 99, w); min.border = Math.min(min.border ?? 99, bd);
          const want = Math.min(/-7$/.test(t) ? 7 : 4.5, Math.max(cr([0, 0, 0], on), cr([255, 255, 255], on)));
          if (w < want - 0.01 || bd < 3 || g[3] < 1 || r.op !== '1' || r.bgi !== 'none') low[[t, m, id, i, st].join(' ')] = `${w.toFixed(2)} border ${bd.toFixed(2)} want ${want.toFixed(2)} ${JSON.stringify(r)}`;
        }
      }
    }
    console.log(t, m, JSON.stringify(min, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
    if (t === 'green' || t === 'def') await pg.screenshot({ path: `${__dirname}/mb-${process.argv[3]}-${t}-${m}.png`, clip: { x: 0, y: 0, width: 1280, height: 700 } });
    await pg.close();
  }
  require('fs').writeFileSync(process.argv[4], JSON.stringify(dump)); await b.close();
})();
