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

/** A body with no `DialogContent`: something must still scroll, and only one thing. */
for (const [width, height] of [[360, 740], [768, 900], [1280, 800]] as const) {
  for (const query of ['body=raw', 'body=raw&title=no', 'body=column']) {
    test(`a long ${query} scrolls from end to end at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`/#/ui-dialog-placement?${query}`);
      await page.getByTestId('placement-open').click();
      const paper = page.getByRole('dialog');
      const first = paper.getByText('Line 1:');
      const last = paper.getByText('Line 60:');
      const add = paper.getByRole('button', { name: 'Add' });
      await expect(add).toBeAttached();
      await paper.hover();
      // A person's wheel, down and then back: a box with its overflow hidden ignores it. Down
      // first, because opening a headerless dialog focuses `Add` and may scroll on its own.
      await page.mouse.wheel(0, 20000);
      await expect(last).toBeInViewport();
      await expect(add).toBeInViewport({ ratio: 1 });
      await page.mouse.wheel(0, -20000);
      await expect(first).toBeInViewport();
      // A column that scrolls itself keeps the paper still, with the actions at the foot.
      if (query === 'body=column') expect(await paper.evaluate((node) => node.scrollTop)).toBe(0);
    });
  }
}
