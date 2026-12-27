import { expect, test, type Page } from '@playwright/test';

/**
 * FUT-6991's layout pieces, read off the PUBLISHED web (MUI) build at a
 * phone (390) and a computer (1280) width, in light and dark. The native
 * harness's `layout-pieces.spec.ts` asserts the same numbers on the native
 * build. `HARNESS_SHOTS` names a folder for the screenshots a run
 * gate keeps; unset, they go to `test-results/`.
 */
const SHOTS = process.env.HARNESS_SHOTS ?? 'test-results';

const rect = (page: Page, id: string) =>
  page.getByTestId(id).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  });

for (const mode of ['light', 'dark'] as const) {
  for (const width of [390, 1280] as const) {
    test(`layout pieces at ${width}, ${mode}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(mode === 'dark' ? '/#/ui-layout-pieces?mode=dark' : '/#/ui-layout-pieces');
      const section = page.getByTestId('ui-layout-pieces-page');
      await expect(section).toBeVisible();

      // The breakpoint hooks read the window.
      await expect(page.getByTestId('pieces-down-sm')).toHaveText(width < 600 ? 'down sm: yes' : 'down sm: no');
      await expect(page.getByTestId('pieces-up-md')).toHaveText(width >= 900 ? 'up md: yes' : 'up md: no');
      // useUiColor reads the mode's own primary off the theme around it.
      await expect(page.getByTestId('pieces-ui-color')).toHaveText(mode === 'dark' ? 'primary: #818CF8' : 'primary: #6366F1');
      // A mouse-driven desktop Chromium, and Text's balanced wrapping as the browser computes it.
      await expect(page.getByTestId('pieces-coarse')).toHaveText('coarse pointer: no');
      await expect(page.getByTestId('pieces-balanced')).toHaveCSS('text-wrap', 'balance');

      // The inline action: in the sentence's line with a mouse from `md`, on its own 40px line below it.
      const sentence = await rect(page, 'pieces-sentence');
      const action = await rect(page, 'pieces-inline');
      await expect(page.getByTestId('pieces-inline')).toHaveCSS('padding', '0px');
      if (width >= 900) {
        expect(action.left).toBeGreaterThanOrEqual(sentence.right);
        expect(action.top).toBeLessThan(sentence.bottom);
      } else {
        expect(action.top).toBeGreaterThanOrEqual(sentence.bottom - 1);
        expect(action.height).toBeCloseTo(40, 0);
      }
      await expect(page.getByTestId('pieces-bullets')).toHaveCSS('list-style-type', 'disc');
      expect(sentence.left - (await rect(page, 'pieces-bullets')).left).toBeCloseTo(20, 0);

      // A figure: 28px, bold, on a 1.1 line.
      const figure = page.getByTestId('pieces-figure');
      await expect(figure).toHaveCSS('font-size', '28px');
      await expect(figure).toHaveCSS('font-weight', '700');
      expect(await figure.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight))).toBeCloseTo(30.8, 1);

      // A text link asked for 40px: its box is that tall, its row no taller than the plain link's line.
      const tall = await rect(page, 'pieces-link-tall');
      const plain = await rect(page, 'pieces-link');
      expect(tall.height).toBeGreaterThanOrEqual(40);
      expect((tall.top + tall.bottom) / 2).toBeCloseTo((plain.top + plain.bottom) / 2, 0);
      expect((await rect(page, 'pieces-links')).height).toBeCloseTo(plain.height, 0);

      // Columns: stacked on the phone, side by side 3:2 once its own box is 760 wide.
      const columns = await rect(page, 'pieces-columns');
      if (columns.width >= 760) {
        await expect.poll(async () => (await rect(page, 'pieces-col-b')).top).toBe((await rect(page, 'pieces-col-a')).top);
        const a = await rect(page, 'pieces-col-a');
        const b = await rect(page, 'pieces-col-b');
        expect(a.width / b.width).toBeCloseTo(1.5, 1);
      } else {
        const a = await rect(page, 'pieces-col-a');
        const b = await rect(page, 'pieces-col-b');
        expect(b.top).toBeGreaterThanOrEqual(a.bottom);
        expect(a.width).toBeCloseTo(columns.width, 0);
      }

      // Columns in a centred parent takes the width it is offered (never 0), and a third
      // child takes one column of a new row, as a grid flows it.
      const host = await rect(page, 'pieces-centred-host');
      const centred = await rect(page, 'pieces-centred');
      expect(centred.width).toBeCloseTo(host.width, 0);
      if (centred.width >= 500) {
        await expect.poll(async () => (await rect(page, 'pieces-centred-b')).top).toBe((await rect(page, 'pieces-centred-a')).top);
        expect((await rect(page, 'pieces-centred-c')).width).toBeCloseTo((await rect(page, 'pieces-centred-a')).width, 0);
      } else {
        expect((await rect(page, 'pieces-centred-a')).width).toBeCloseTo(centred.width, 0);
      }

      // In a row it takes what the label beside it leaves, up to the row's end.
      const rowHost = await rect(page, 'pieces-row-host');
      const row = await rect(page, 'pieces-row');
      expect(row.left).toBeGreaterThanOrEqual((await rect(page, 'pieces-row-label')).right);
      expect(row.right).toBeCloseTo(rowHost.right, 0);
      if (row.width >= 500) {
        await expect.poll(async () => (await rect(page, 'pieces-row-b')).top).toBe((await rect(page, 'pieces-row-a')).top);
      }

      // Under a centred box with only a maxWidth it is its content's width, never 0;
      // with width 100% under the same maxWidth it is the pane's width, side by side from 300.
      const cmax = await rect(page, 'pieces-cmax');
      expect(cmax.width).toBeGreaterThan(80);
      expect(cmax.width).toBeCloseTo((await rect(page, 'pieces-cmax-pane')).width, 0);
      expect((await rect(page, 'pieces-cmax-a')).width).toBeGreaterThan(80);
      const cfull = await rect(page, 'pieces-cfull');
      expect(cfull.width).toBeCloseTo(Math.min(400, host.width), 0);
      if (cfull.width >= 300) {
        await expect.poll(async () => (await rect(page, 'pieces-cfull-b')).top).toBe((await rect(page, 'pieces-cfull-a')).top);
      }

      // Offered exactly `from` (maxWidth 400, from 400) once the window allows it: side by side, never 0.
      const cexact = await rect(page, 'pieces-cexact');
      expect(cexact.width).toBeGreaterThan(80);
      if (cexact.width >= 400) {
        await expect.poll(async () => (await rect(page, 'pieces-cexact-b')).top).toBe((await rect(page, 'pieces-cexact-a')).top);
      }

      // Box placement: the bar spans the clipped pane's top; the reticle keeps its ratio.
      const pane = await rect(page, 'pieces-pane');
      const bar = await rect(page, 'pieces-bar');
      expect(bar.top).toBeCloseTo(pane.top, 0);
      expect(bar.width).toBeCloseTo(pane.width, 0);
      expect(pane.width).toBeLessThanOrEqual(320);
      const reticle = await rect(page, 'pieces-reticle');
      expect(reticle.height).toBeCloseTo(reticle.width, 0);
      await expect(page.getByTestId('pieces-pane')).toHaveCSS('overflow', 'hidden');
      await expect(page.getByTestId('pieces-edge')).toHaveCSS('border-bottom-width', '1px');
      await expect(page.getByTestId('pieces-edge')).toHaveCSS('border-top-width', '0px');

      // Text: one line, even digits.
      const code = page.getByTestId('pieces-code');
      await expect(code).toHaveCSS('font-variant-numeric', 'tabular-nums');
      await expect(code).toHaveCSS('white-space', 'nowrap');
      const lines = await code.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
      expect(lines).toBe(1);

      // Every device glyph drew a path, and so did the one imported from `icons/glyphs/`.
      for (const name of ['TvOutlined', 'ScaleOutlined', 'PrintOutlined', 'CreditScoreOutlined', 'LocalAtmOutlined', 'DeliveryDiningOutlined', 'LocalDiningOutlined', 'LockOutlined', 'LockOpenOutlined']) {
        expect(await page.getByTestId(`pieces-glyph-${name}`).locator('path').count()).toBeGreaterThan(0);
      }

      await section.screenshot({ path: `${SHOTS}/web-layout-pieces-${width}-${mode}.png` });
    });
  }
}

/** How many times the box's own style or its cells' change over `ms`: 0 once it has settled. */
const styleChanges = (page: Page, id: string, ms: number) =>
  page.getByTestId(id).evaluate(
    (el, wait) =>
      new Promise<number>((resolve) => {
        let changes = 0;
        const observer = new MutationObserver((records) => {
          changes += records.length;
        });
        observer.observe(el, { attributes: true, subtree: true, attributeFilter: ['style', 'class'] });
        setTimeout(() => {
          observer.disconnect();
          resolve(changes);
        }, wait);
      }),
    ms,
  );

/** Two cells side by side: the second starts on the first's line. */
const sideBySide = async (page: Page, a: string, b: string) => Math.abs((await rect(page, a)).top - (await rect(page, b)).top) < 1;

/**
 * Sets the viewport so the box measures exactly `box` px. The shell's chrome is
 * read again after each resize, never taken from one early reading: under load
 * the page can still be settling when it is read (FUT-7035).
 */
async function sizeBoxTo(page: Page, id: string, box: number): Promise<void> {
  await expect
    .poll(async () => {
      const width = Math.round((await rect(page, id)).width);
      if (width !== box) {
        const viewport = page.viewportSize()?.width ?? 1280;
        await page.setViewportSize({ width: viewport + box - width, height: 900 });
      }
      return width;
    })
    .toBe(box);
}

test('Columns across resizes: exact `from`, a px either side, shrink and grow back', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/#/ui-layout-pieces');
  await expect(page.getByTestId('pieces-cexact')).toBeVisible();

  // A px at a time down from 1280 and back: every two-column box keeps both columns on one line.
  for (const viewport of [1279, 1278, 1279, 1280]) {
    await page.setViewportSize({ width: viewport, height: 900 });
    for (const [a, b] of [['pieces-col-a', 'pieces-col-b'], ['pieces-row-a', 'pieces-row-b'], ['pieces-cfull-a', 'pieces-cfull-b']] as const) {
      await expect.poll(() => sideBySide(page, a, b)).toBe(true);
    }
  }

  // A content-sized box at exactly `from` settles side by side and stays still.
  await expect.poll(() => sideBySide(page, 'pieces-cexact-a', 'pieces-cexact-b')).toBe(true);
  expect((await rect(page, 'pieces-cexact')).width).toBeCloseTo(400, 0);
  expect(await styleChanges(page, 'pieces-cexact', 1000)).toBe(0);

  // Shrink, then grow back: the content-sized box returns to its fresh-load width.
  const fresh = (await rect(page, 'pieces-cmax')).width;
  await page.setViewportSize({ width: 360, height: 900 });
  await expect.poll(async () => (await rect(page, 'pieces-cmax')).width).toBeLessThan(fresh);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect.poll(async () => (await rect(page, 'pieces-cmax')).width).toBeCloseTo(fresh, 0);
  await expect.poll(() => sideBySide(page, 'pieces-cmax-a', 'pieces-cmax-b')).toBe(true);

  // The 760 Columns with its box at 760, 759, 760, 761 px: row, column, row, row.
  for (const [box, wide] of [[760, true], [759, false], [760, true], [761, true]] as const) {
    await sizeBoxTo(page, 'pieces-columns', box);
    await expect.poll(() => sideBySide(page, 'pieces-col-a', 'pieces-col-b')).toBe(wide);
    expect(await styleChanges(page, 'pieces-columns', 300)).toBe(0);
  }
});
