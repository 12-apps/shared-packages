import { expect, test } from '@playwright/test';

/** FUT-8178: `HtmlFrame` through the PUBLISHED native build: its size, and its white ground in both themes. */
for (const mode of ['light', 'dark'] as const) {
  test(`the frame keeps its size and its white ground, ${mode}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(mode === 'dark' ? '/?mode=dark' : '/');
    const full = page.getByTestId('html-frame-full');
    await expect(full).toHaveCSS('height', '160px');
    await expect(full).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(full).toHaveCSS('border-top-width', '0px');

    const section = await page.getByTestId('section-html-frame').boundingBox();
    expect((await full.boundingBox())?.width).toBeCloseTo(section?.width ?? 0, 0);

    await expect(page.getByTestId('html-frame-narrow')).toHaveCSS('width', '240px');
    await expect(page.getByTestId('html-frame-narrow')).toHaveCSS('height', '120px');
  });
}
