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

      // Every device glyph drew a path.
      for (const name of ['TvOutlined', 'ScaleOutlined', 'PrintOutlined', 'CreditScoreOutlined', 'LocalAtmOutlined', 'DeliveryDiningOutlined', 'LocalDiningOutlined', 'LockOutlined']) {
        expect(await page.getByTestId(`pieces-glyph-${name}`).locator('path').count()).toBeGreaterThan(0);
      }

      await section.screenshot({ path: `${SHOTS}/web-layout-pieces-${width}-${mode}.png` });
    });
  }
}
