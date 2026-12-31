// node drive.cjs <outRoot> <web|native> <port>
const { chromium } = require(process.env.PW || '/home/user/wt/sp-8028/packages/ui/node_modules/playwright');
const fs = require('fs');
const [out, target, base] = process.argv.slice(2); // base: http://localhost:6018/after-web
const STORIES = [
  ['button', 'form-button--all-colors', true], ['button-variants', 'form-button--all-variants', true],
  ['chip', 'indicators-chip--all-states'], ['chip-themes', 'indicators-chip-tests--theme-variations'],
  ['checkbox', 'form-checkbox--colors'], ['switch', 'form-switch--colors'],
  ['badge', 'indicators-badge--all-variants'], ['badge-colors', 'indicators-badge--colors'],
  ...(target === 'web' ? [['pagination', 'navigation-pagination--default'], ['pagination-secondary', 'navigation-pagination--secondary-color'], ['tabs', 'navigation-tabs--all-variants'], ['tabs-states', 'navigation-tabs--secondary-color']]
    : [['tabs','navigation-tabs-native--menu-strips'],['tabs-states','navigation-tabs-native--variants-and-states']]),
];
const measure = () => {
  const parse = (c) => { const m = c.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; };
  const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
  const lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const rows = [];
  for (const el of document.querySelectorAll('#storybook-root *')) {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(' ');
    if (!own && el.tagName.toLowerCase() !== 'svg') continue;
    const stack = []; let opacity = 1, img = false;
    for (let p = el; p; p = p.parentElement) { const s = getComputedStyle(p); opacity *= Number(s.opacity); if (s.backgroundImage !== 'none') img = true; const b = parse(s.backgroundColor); if (b[3] > 0) { stack.push(b); if (b[3] >= 1) break; } }
    const bg = stack.reverse().reduce((g, c) => over(c, g), [255, 255, 255, 1]);
    const raw = getComputedStyle(el).color, ink = over(parse(raw), bg);
    const [a, b] = [lum(ink), lum(bg)].sort((x, y) => y - x);
    rows.push({ text: (own || '<svg>').slice(0, 40), ink: raw, bg: `rgb(${bg.slice(0, 3).map(Math.round).join(', ')})`, ratio: Number(((a + 0.05) / (b + 0.05)).toFixed(2)), ...(opacity < 1 ? { opacity } : {}), ...(img ? { gradient: true } : {}) });
  }
  return rows;
};
(async () => {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const all = []; const errors = [];
  for (const mode of ['light', 'dark']) for (const width of [320, 390, 1280, 1920]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.on('pageerror', (e) => errors.push(`${mode} ${width} ${e.message.slice(0, 160)}`));
    page.on('console', (m) => m.type() === 'error' && errors.push(`${mode} ${width} ${m.text().slice(0, 160)}`));
    for (const [name, id, hover] of STORIES) {
      await page.goto(`${base}/iframe.html?id=${id}&viewMode=story&globals=theme:${mode}`, { waitUntil: 'load' });
      await page.waitForFunction(() => document.body.classList.contains('sb-show-main') && document.querySelector('#storybook-root')?.children.length, null, { timeout: 90000 });
      await page.waitForTimeout(500);
      fs.mkdirSync(`${out}/${name}`, { recursive: true });
      await page.screenshot({ path: `${out}/${name}/${target}-${mode}-${width}.png` });
      all.push({ name, target, mode, width, state: 'rest', rows: await page.evaluate(measure) });
      if (hover) for (const label of ['Primary', 'Secondary', 'Solid', 'Gradient']) {
        const b = page.getByRole('button', { name: label, exact: true }).first();
        if (!(await b.count())) continue;
        await b.scrollIntoViewIfNeeded(); await b.hover();
        if (target === 'native') await page.mouse.down();
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${out}/${name}/${target}-${mode}-${width}-hover-${label.toLowerCase()}.png` });
        all.push({ name, target, mode, width, state: `hover ${label}`, rows: (await page.evaluate(measure)).filter((r) => r.text.toLowerCase() === label.toLowerCase()) });
        if (target === 'native') await page.mouse.up();
        await page.mouse.move(0, 0);
      }
    }
    await page.close();
  }
  await browser.close();
  fs.writeFileSync(`${out}/ratios-r1-${target}.json`, JSON.stringify(all, null, 1));
  console.log('states', all.length, 'errors', errors.length, [...new Set(errors)].slice(0, 6));
})().catch((e) => { console.error(e.message); process.exit(1); });
