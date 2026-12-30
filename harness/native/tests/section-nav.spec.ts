import { expect, test, type Page } from '@playwright/test';

/** FUT-7277: the `SectionNav` bar through the PUBLISHED native build. */
const boxOf = async (page: Page, id: string): Promise<{ x: number; y: number; width: number; height: number }> => {
  const box = await page.getByTestId(id).boundingBox();
  if (!box) throw new Error(`${id} is not on the page`);
  return box;
};

for (const mode of ['light', 'dark'] as const) {
  for (const width of [320, 390] as const) {
    test(`the bar keeps its five targets apart and acts on a tap at ${width}, ${mode}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/?mode=${mode}`);
      const section = page.getByTestId('section-section-nav');
      await section.scrollIntoViewIfNeeded();
      const asked = page.getByTestId('section-nav-asked');

      const row = ['dest-split', 'dest-equal', 'primary', 'dest-print', 'dest-more'];
      const boxes = await Promise.all(row.map((id) => boxOf(page, `verbs-${id}`)));
      boxes.forEach((box, index) => {
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        const next = boxes[index + 1];
        if (next) expect(box.x + box.width).toBeLessThanOrEqual(next.x + 0.5);
      });
      const surface = await boxOf(page, 'verbs-surface');
      expect(String(Math.round(surface.height))).toBe(await page.getByTestId('section-nav-inset').textContent());

      // The part of the raised button that stands above the bar takes the press too.
      const disc = await boxOf(page, 'verbs-primary-disc');
      expect(disc.y).toBeLessThan(surface.y);
      await page.mouse.click(disc.x + disc.width / 2, disc.y + 4);
      await expect(asked).toHaveText('pay');

      // Dimmed still answers; a slot whose write is in flight does not.
      await page.getByTestId('verbs-dest-split').click();
      await expect(asked).toHaveText('split');
      await page.getByTestId('verbs-dest-print').click();
      await expect(asked).toHaveText('split');
      await section.screenshot({ path: `test-results/section-nav-${mode}-${width}.png` });
    });

    test(`the last slot's count is whole inside the bar at ${width}, ${mode}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/?mode=${mode}`);
      await page.getByTestId('section-section-nav').scrollIntoViewIfNeeded();

      const bar = await boxOf(page, 'places-surface');
      const count = page.getByTestId('places-dest-close-badge-content-wrapper');
      await expect(count).toHaveText('99+');
      const badge = await boxOf(page, 'places-dest-close-badge-content-wrapper');
      expect(badge.x + badge.width).toBeLessThanOrEqual(bar.x + bar.width);

      for (const id of ['dest-tables', 'dest-reservations', 'primary', 'dest-service', 'dest-close']) {
        expect((await boxOf(page, `places-${id}`)).width).toBeGreaterThanOrEqual(44);
      }
      // Nothing runs past the bar, nor the bar past the screen.
      const last = await boxOf(page, 'places-dest-close');
      expect(last.x + last.width).toBeLessThanOrEqual(bar.x + bar.width + 0.5);
      expect(bar.x + bar.width).toBeLessThanOrEqual(width);
    });
  }
}
