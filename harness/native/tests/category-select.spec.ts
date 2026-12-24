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

// What a soft keyboard leaves of a phone on its side, and of a small one. `row`
// is the list's floor; the lowest room has none left for the tray.
const SHORT_ROOMS = [
  { shape: 'panel', width: 844, height: 180, row: 0, tray: false },
  { shape: 'panel', width: 844, height: 260, row: 36, tray: true },
  { shape: 'sheet', width: 320, height: 308, row: 42, tray: true },
] as const;

for (const { shape, width, height, row, tray } of SHORT_ROOMS) {
  test(`keeps the foot in reach and a row of the list in a short room (${shape}, ${width}x${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const part = (name: string) => page.getByTestId(`category-select-${name}`);
    await part('trigger').click();
    for (const id of ['option-waters', 'option-acai', 'category-sauces', 'category-breads']) await part(id).click();
    await page.setViewportSize({ width, height });
    const edges = async (name: string): Promise<{ top: number; bottom: number }> => {
      const box = await part(name).boundingBox();
      return box ? { top: box.y, bottom: box.y + box.height } : { top: Number.NaN, bottom: Number.NaN };
    };
    await expect.poll(async () => (await edges('panel')).bottom).toBeLessThanOrEqual(height);
    await expect(part('pinned')).toHaveCount(tray ? 1 : 0);
    // The list's rows on show: from its top to where the footer starts.
    await expect
      .poll(async () => Math.round((await edges('footer')).top - (await edges('list')).top))
      .toBeGreaterThanOrEqual(row);
    expect((await edges('footer')).bottom).toBeLessThanOrEqual((await edges('panel')).bottom);
    // The quick actions start where the search ends, and take a finger's height.
    const actions = await edges('select-all');
    expect(actions.bottom - actions.top).toBeGreaterThanOrEqual(44);
    expect(actions.top).toBeGreaterThanOrEqual((await edges('search')).bottom);
    await page.screenshot({ path: `test-results/category-select-short-${width}x${height}.png` });
    if (row > 0) {
      // What the search finds is picked in that row.
      await part('search').fill('sucos');
      await part('option-juices').click();
      await expect(part('option-juices')).toHaveAttribute('aria-selected', 'true');
    }
    await part('apply').click();
    await expect(part('value')).toHaveText(row > 0 ? /juices/ : /waters/);
    await expect(part('value')).toHaveText(/breads/);
  });
}
