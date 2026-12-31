const { chromium } = require('/home/user/wt/sp-8028/packages/ui/node_modules/playwright'); const fs = require('fs');
const out = '/home/user/wt/sp-8028/.verify/r1/marks'; fs.mkdirSync(out, { recursive: true });
const ratio = (el, inkOf) => { const p = (c) => { const m = c.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; }; const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
  const L = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const st = []; for (let e = el; e; e = e.parentElement) { const b = p(getComputedStyle(e).backgroundColor); if (b[3] > 0) st.push(b); if (b[3] >= 1) break; }
  const bg = st.reverse().reduce((g, c) => over(c, g), [255, 255, 255, 1]); const raw = getComputedStyle(el).color; const ink = over(p(raw), bg); const [a, b] = [L(ink), L(bg)].sort((x, y) => y - x);
  return { ink: raw, bg: bg.slice(0, 3).map(Math.round).join(','), ratio: +((a + .05) / (b + .05)).toFixed(2) }; };
(async () => { const br = await chromium.launch({ executablePath: process.env.CHROME });
  for (const mode of ['light', 'dark']) for (const width of [390, 1280]) for (const v of ['main', 'r1b']) {
    const pg = await br.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 3 }); const go = async (t, id, a = '') => { await pg.goto(`http://localhost:6018/${v}-${t}/iframe.html?id=${id}&viewMode=story&globals=theme:${mode}${a}`); await pg.waitForFunction(() => document.querySelector('#storybook-root')?.children.length); await pg.waitForTimeout(3000); };
    await go('web', 'navigation-tabs-tests--closable-tabs-test', '&args=variant:pills');
    const c = pg.locator('.MuiTab-root.Mui-selected [role=button]').first();
    if (await c.count()) { await pg.mouse.move(0, 800); await pg.waitForTimeout(400); console.log(mode, width, v, 'close rest', JSON.stringify(await c.evaluate(ratio)));
      await pg.locator('.MuiTabs-root').first().screenshot({ path: `${out}/tabs-${mode}-${width}-${v}.png` }); await c.hover(); await pg.waitForTimeout(500); console.log(mode, width, v, 'close hover', JSON.stringify(await c.evaluate(ratio)));
      await pg.locator('.MuiTabs-root').first().screenshot({ path: `${out}/tabs-${mode}-${width}-${v}-hover.png` }); } else console.log('no selected closable', mode, width, v, await pg.locator('[role=tab]').allTextContents());
    for (const t of ['web', 'native']) { await go(t, 'form-switch--variants');
      const box = pg.getByRole('checkbox', { name: 'Toggle with text' }).or(pg.getByRole('switch', { name: 'Toggle with text' })).first();
      for (const st of ['a', 'b']) { const on = t === 'web' ? await box.isChecked() : (await box.getAttribute('aria-checked')) === 'true'; const el = t === 'web' ? box.locator('xpath=ancestor::*[contains(@class,"MuiSwitch-root")]') : box;
        await pg.mouse.move(0, 800); await pg.waitForTimeout(700); await el.screenshot({ path: `${out}/switch-${t}-${mode}-${width}-${v}-${on ? 'on' : 'off'}.png` }); await box.click({ force: true }); } }
    await pg.close(); }
  await br.close(); })().catch((e) => { console.error(e); process.exit(1); });
