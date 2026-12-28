import { expect, test, type Page } from '@playwright/test';

/** The native `DateRangePicker` of the PUBLISHED build: its three ways in, its two layouts, and a dialog around it. */
async function openGallery(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('gallery')).toBeVisible();
}

test.describe('the native DateRangePicker', () => {
  test('moves the range by a quick range, by two taps and by a typed day', async ({ page }) => {
    await openGallery(page);
    const picker = page.getByTestId('range-panel');
    const value = page.getByTestId('range-panel-value');

    await page.getByTestId('range-panel-quick-this-month').click();
    await expect(value).toHaveText('2026-03-01 a 2026-03-14');
    await expect(page.getByTestId('range-panel-from')).toHaveValue('01/03/2026');

    await picker.getByRole('gridcell', { name: '16 de março de 2026' }).click();
    await expect(page.getByTestId('range-panel-status')).toHaveText('Escolha as duas datas.');
    await picker.getByRole('gridcell', { name: '18 de março de 2026' }).click();
    await expect(value).toHaveText('2026-03-16 a 2026-03-18');

    const to = page.getByTestId('range-panel-to');
    await to.fill('');
    await to.pressSequentially('02042026');
    await expect(value).toHaveText('2026-03-16 a 2026-04-02');
    await page.getByTestId('section-date-range-picker').screenshot({ path: 'test-results/date-range-picker.png' });
  });

  test('refuses a quick range over the cap, and says why', async ({ page }) => {
    await openGallery(page);
    const entry = page.getByTestId('range-panel-quick-last-365-days');
    await expect(entry).toBeDisabled();
    await expect(entry).toContainText('O período não pode exceder 90 dias.');
    // `force`: a disabled entry takes no press, so a plain click would wait for it.
    await entry.click({ force: true });
    await expect(page.getByTestId('range-panel-value')).toHaveText('2026-03-08 a 2026-03-14');
  });

  test('keeps a quick range a touch target tall, and fits a 320 screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await openGallery(page);
    const entry = await page.getByTestId('range-panel-quick-today').boundingBox();
    expect(entry?.height).toBeGreaterThanOrEqual(44);
    for (const id of ['range-panel', 'range-panel-from', 'range-panel-to', 'range-page', 'range-page-from', 'range-page-to']) {
      const box = await page.getByTestId(id).boundingBox();
      if (!box) throw new Error(`${id} has no box`);
      expect(box.x, id).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, id).toBeLessThanOrEqual(320);
    }
  });

  test('stands the fields beside the months on a wide screen, from the first frame it paints', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    /* eslint-disable test-flakiness/no-animation-wait -- the painted frames are what is under test: this records them, it waits for none. */
    await page.addInitScript(() => {
      const frames: boolean[] = [];
      Object.assign(window, { rangeFrames: frames });
      const sample = (): void => {
        const months = document.querySelector('[data-testid="range-page"] [data-testid="calendar-month-0"]');
        const from = document.querySelector('[data-testid="range-page-from"]');
        if (months && from) frames.push(from.getBoundingClientRect().left >= months.getBoundingClientRect().right);
        if (frames.length < 20) requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    /* eslint-enable test-flakiness/no-animation-wait */
    await openGallery(page);
    const frames = () => page.evaluate(() => (window as unknown as { rangeFrames: boolean[] }).rangeFrames);
    await expect.poll(async () => (await frames()).length).toBe(20);
    expect(await frames()).not.toContain(false);
  });

  test('in a dialog: Escape closes it with the focus back, and a cancelled edit is gone on reopening', async ({ page }) => {
    await openGallery(page);
    const open = page.getByTestId('range-dialog-open');
    const from = page.getByTestId('range-in-dialog-from');
    const value = page.getByTestId('range-dialog-value');

    await open.press('Enter');
    await expect(from).toHaveValue('08/03/2026');
    await page.keyboard.press('Escape');
    await expect(from).toBeHidden();
    // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
    await expect(open).toBeFocused();

    await open.click();
    await page.getByTestId('range-in-dialog-quick-yesterday').click();
    await expect(from).toHaveValue('13/03/2026');
    await page.getByTestId('range-dialog-cancel').click();
    await expect(value).toHaveText('2026-03-08 a 2026-03-14');

    await open.click();
    await expect(from).toHaveValue('08/03/2026');
    await page.getByTestId('range-in-dialog-quick-yesterday').click();
    await page.getByTestId('range-dialog-apply').click();
    await expect(from).toBeHidden();
    await expect(value).toHaveText('2026-03-13 a 2026-03-13');
  });
});
