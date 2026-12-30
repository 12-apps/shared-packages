import { expect, test } from '@playwright/test';

/** FUT-9457: `placeByWidth()` through the PUBLISHED web build, measured in a browser. */
for (const { at, window, box } of [
  { at: 'under 390px the screen below the offset', window: [360, 740], box: [0, 40, 360, 700] },
  { at: 'from 390px a sheet at the foot', window: [768, 1024], box: [0, null, 768, null] },
  { at: 'from 900px the end panel', window: [1280, 800], box: [860, 40, 420, 760] },
] as const) {
  test(`the placed dialog is ${at}`, async ({ page }) => {
    const [width, height] = window;
    await page.setViewportSize({ width, height });
    await page.goto('/#/ui-dialog-placement');
    await page.getByTestId('placement-open').click();
    const paper = page.getByRole('dialog');
    const [x, y, w, h] = box;
    // The sheet is as tall as its content, so only its width and its foot are fixed.
    await expect
      .poll(async () => {
        const drawn = await paper.boundingBox();
        return drawn && [drawn.x, y === null ? null : drawn.y, drawn.width, h === null ? null : drawn.height, drawn.y + drawn.height];
      })
      .toEqual([x, y, w, h, height]);
    await page.keyboard.press('Escape');
    await expect(paper).toHaveCount(0);
  });
}
