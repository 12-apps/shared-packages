import { expect, test } from '@playwright/test';

/**
 * The native `CategorySelect` from the PUBLISHED tarball: it finds a category
 * with no accent typed, tells the host on Aplicar alone, drops the draft on the
 * way back, and is a sheet at the foot of a phone and a panel on a wider window.
 */
for (const mode of ['light', 'dark'] as const) {
  test(`applies what is marked, and drops it on the way back (${mode})`, async ({ page }) => {
    await page.goto(mode === 'dark' ? '/?mode=dark' : '/');
    const trigger = page.getByTestId('category-select-trigger');
    const panel = page.getByTestId('category-select-panel');
    const value = page.getByTestId('category-select-value');

    await trigger.click();
    await expect(panel).toBeVisible();
    await expect.poll(async () => {
      const box = await panel.boundingBox();
      return box && [box.x, box.width, Math.round(box.y + box.height)];
    }).toEqual([0, 420, 900]);
    await page.getByTestId('category-select-search').fill('agua');
    await page.getByTestId('category-select-option-waters').click();
    await expect(value).toHaveText('Aplicadas: -');
    await page.screenshot({ path: `test-results/category-select-sheet-${mode}.png` });

    await page.getByTestId('category-select-apply').click();
    await expect(panel).toBeHidden();
    await expect(value).toHaveText('Aplicadas: waters');
    await expect(page.getByTestId('category-select-count')).toHaveText('1');

    await trigger.click();
    await page.getByTestId('category-select-search').fill('acai');
    await page.getByTestId('category-select-option-acai').click();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(value).toHaveText('Aplicadas: waters');

    await page.getByTestId('category-select-clear-trigger').click();
    await expect(value).toHaveText('Aplicadas: -');
    await expect(panel).toBeHidden();
  });
}

test('stands beside the field on a wider window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  const trigger = page.getByTestId('category-select-trigger');
  await trigger.click();
  const panel = page.getByTestId('category-select-panel');
  await expect(panel).toBeVisible();
  await expect
    .poll(async () => {
      const [field, box] = [await trigger.boundingBox(), await panel.boundingBox()];
      return field && box && box.width < 1280 && Math.abs(box.x - field.x) <= 1;
    })
    .toBe(true);
  await page.screenshot({ path: 'test-results/category-select-panel.png' });
});

// 180 is about what a soft keyboard leaves of a phone on its side.
for (const [shape, width, height] of [['panel', 844, 180], ['sheet', 320, 308]] as const) {
  test(`keeps the foot whole and in reach in a short room (${shape})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const part = (name: string) => page.getByTestId(`category-select-${name}`);
    await part('trigger').click();
    await part('option-waters').click();
    await part('option-acai').click();
    await page.setViewportSize({ width, height });
    const bottomOf = async (name: string): Promise<number> => {
      const box = await part(name).boundingBox();
      return box ? box.y + box.height : Number.POSITIVE_INFINITY;
    };
    await expect.poll(() => bottomOf('panel')).toBeLessThanOrEqual(height);
    await expect.poll(async () => (await bottomOf('panel')) - (await bottomOf('footer'))).toBeGreaterThanOrEqual(0);
    // The quick actions start where the search ends, and take a finger's height.
    const actions = await part('select-all').boundingBox();
    expect(actions?.height).toBeGreaterThanOrEqual(44);
    expect(actions?.y).toBeGreaterThanOrEqual(await bottomOf('search'));
    await page.screenshot({ path: `test-results/category-select-short-${shape}.png` });
    await part('apply').click();
    await expect(part('value')).toHaveText('Aplicadas: waters, acai');
  });
}
