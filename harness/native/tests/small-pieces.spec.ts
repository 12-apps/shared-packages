import { expect, test, type Page } from '@playwright/test';

/**
 * FUT-7236..7238's small pieces, read off the react-native-web render of the
 * PUBLISHED native build at the two phone widths, light and dark.
 * `HARNESS_SHOTS` names a folder for the screenshots a run gate keeps.
 */
const SHOTS = process.env.HARNESS_SHOTS ?? 'test-results';

const rect = (page: Page, id: string) =>
  page.getByTestId(id).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, left: r.left, bottom: r.bottom, width: r.width, height: r.height };
  });

const open = async (page: Page, width: number, mode: 'light' | 'dark') => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(mode === 'dark' ? '/?mode=dark' : '/');
};

for (const mode of ['light', 'dark'] as const) {
  for (const width of [320, 390] as const) {
    test(`separator at ${width}, ${mode}`, async ({ page }) => {
      await open(page, width, mode);
      const section = page.getByTestId('section-separator');
      await section.scrollIntoViewIfNeeded();

      const solid = await rect(page, 'sep-solid');
      expect(solid.height).toBe(3);
      expect((await rect(page, 'sep-hairline')).height).toBe(1);
      expect((await rect(page, 'sep-half')).width).toBeCloseTo(solid.width / 2, 0);

      // Dashes and dots are drawn, over the whole run.
      for (const id of ['sep-dashed', 'sep-dotted']) {
        const line = page.getByTestId(id).locator('line');
        await expect(line).toHaveAttribute('stroke-dasharray', /\d/);
        expect((await line.evaluate((el) => el.getBoundingClientRect().width))).toBeCloseTo(solid.width, 0);
      }

      // The label sits between two visible rules, centred.
      const labelled = page.getByTestId('sep-labelled');
      const rules = await labelled.evaluate((el) =>
        Array.from(el.children).map((child) => child.getBoundingClientRect().width),
      );
      expect(rules).toHaveLength(3);
      expect(rules[0]).toBeGreaterThanOrEqual(16);
      expect(rules[0]).toBeCloseTo(rules[2] ?? 0, 0);

      // Vertical: its own length, or the whole row when labelled.
      expect((await rect(page, 'sep-vertical')).height).toBe(40);
      expect((await rect(page, 'sep-vertical-labelled')).height).toBeCloseTo(120, 0);

      await section.screenshot({ path: `${SHOTS}/separator-${mode}-${width}.png` });
    });
  }
}

for (const mode of ['light', 'dark'] as const) {
  for (const width of [320, 390] as const) {
    test(`collapsible at ${width}, ${mode}`, async ({ page }) => {
      await open(page, width, mode);
      const section = page.getByTestId('section-collapsible');
      await section.scrollIntoViewIfNeeded();
      const inside = page.getByTestId('col-inside');
      const after = () => rect(page, 'col-after').then((r) => r.top);

      // Closed: kept in the document, out of sight and of the accessibility tree.
      await expect(inside).toBeHidden();
      await expect(inside).toHaveCount(1);
      const closedAt = await after();

      await page.getByTestId('col-toggle').click();
      await expect(inside).toBeVisible();
      await inside.click();
      await expect(inside).toHaveText('Somar 1');
      await expect.poll(after).toBeGreaterThanOrEqual(closedAt + 40);
      await section.screenshot({ path: `${SHOTS}/collapsible-open-${mode}-${width}.png` });

      // It moves both ways and keeps its state.
      await page.getByTestId('col-toggle').click();
      await expect(inside).toBeHidden();
      await expect.poll(after).toBeCloseTo(closedAt, 0);
      await section.screenshot({ path: `${SHOTS}/collapsible-closed-${mode}-${width}.png` });
      await page.getByTestId('col-toggle').click();
      await expect(inside).toHaveText('Somar 1');
    });
  }
}
