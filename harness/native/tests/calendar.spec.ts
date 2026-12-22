import { expect, test, type Page } from '@playwright/test';

/** The native `Calendar` of the PUBLISHED build: a day, a range and a birth year, picked in a browser. */
async function openGallery(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('gallery')).toBeVisible();
}

test.describe('the native Calendar', () => {
  test('picks a day, and not a disabled one', async ({ page }) => {
    await openGallery(page);
    const calendar = page.getByTestId('calendar-single');
    await expect(calendar.getByRole('heading', { level: 2 })).toHaveText('Março de 2026');
    await calendar.getByRole('gridcell', { name: '18 de março de 2026' }).click();
    await expect(page.getByTestId('calendar-single-value')).toHaveText('Dia: 18');
    // `force`: the disabled day takes no press at all, so a plain click would wait for it.
    await calendar.getByRole('gridcell', { name: '20 de março de 2026' }).click({ force: true });
    await expect(page.getByTestId('calendar-single-value')).toHaveText('Dia: 18');
    await page.getByTestId('section-calendar').screenshot({ path: 'test-results/calendar.png' });
  });

  test('keeps every day a touch target tall', async ({ page }) => {
    await openGallery(page);
    const box = await page.getByTestId('calendar-single').getByTestId('calendar-date-18').boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  });

  test('bands a range as one unbroken strip', async ({ page }) => {
    await openGallery(page);
    const month = page.getByTestId('calendar-range').getByTestId('calendar-month-0');
    await month.getByTestId('calendar-date-16').click();
    await month.getByTestId('calendar-date-18').click();
    const start = await month.getByTestId('calendar-band-after').boundingBox();
    const middle = await month.getByTestId('calendar-band-full').boundingBox();
    const end = await month.getByTestId('calendar-band-before').boundingBox();
    if (!start || !middle || !end) throw new Error('a band has no box');
    expect(middle.x).toBeCloseTo(start.x + start.width, 0);
    expect(end.x).toBeCloseTo(middle.x + middle.width, 0);
  });

  test('picks a birth date by year, month and day', async ({ page }) => {
    await openGallery(page);
    const calendar = page.getByTestId('calendar-birth');
    await calendar.getByTestId('calendar-year-select').click();
    await calendar.getByTestId('calendar-years-1990').click();
    await calendar.getByTestId('calendar-month-select').click();
    await calendar.getByTestId('calendar-months-2').click();
    await calendar.getByRole('gridcell', { name: '14 de março de 1990' }).click();
    await expect(page.getByTestId('calendar-birth-value')).toHaveText('Ano: 1990');
  });
});
