import { expect, test, type Page } from '@playwright/test';

/** The right edge of the widest thing drawn. */
const rightEdge = (page: Page): Promise<number> =>
  page.locator('body *').evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().right)));

const open = async (page: Page, width: number, query = ''): Promise<void> => {
  await page.setViewportSize({ width, height: 844 });
  await page.goto(`/?view=entitlements${query}`);
};

const note = (page: Page) => page.getByTestId('entitlements-note');

/** Doubles every text drawn so far, once each, as a phone does whose font size is at its largest. */
const doubleText = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const fresh = Array.from(document.querySelectorAll<HTMLElement>('[dir="auto"], [dir="auto"] span')).filter((one) => !one.dataset.doubled);
    const sizes = fresh.map((one) => {
      const { fontSize, lineHeight } = getComputedStyle(one);
      return { font: Number.parseFloat(fontSize) * 2, line: Number.parseFloat(lineHeight) * 2 };
    });
    fresh.forEach((one, index) => {
      const { font, line } = sizes[index]!;
      one.dataset.doubled = 'yes';
      one.style.setProperty('font-size', `${String(font)}px`, 'important');
      if (!Number.isNaN(line)) one.style.setProperty('line-height', `${String(line)}px`, 'important');
    });
  });

/** The plan surface on the native build: the page, its summary, the upsell, the comparison and the page lock. */
for (const width of [320, 390]) {
  test(`asks for a plan from its card at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width);
    await expect(page.getByTestId('tier-card-keeper')).toBeVisible();
    await testInfo.attach('page', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await page.getByTestId('tier-cta-station').click();
    await expect(page.getByTestId('plan-request-open')).toContainText('station');
  });

  test(`says that an ask was refused at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '&state=refused');
    await page.getByTestId('tier-cta-station').click();
    await expect(page.getByTestId('plan-request-error')).toContainText('The server is busy.');
    await testInfo.attach('refused', { body: await page.screenshot(), contentType: 'image/png' });
  });

  test(`follows its links through the router at ${String(width)} px`, async ({ page }) => {
    await open(page, width);
    await page.getByTestId('plan-switch-fog.horn').getByRole('link').click();
    await expect(note(page)).toHaveText('went to /settings/horn');
    await open(page, width, '&screen=summary');
    await page.getByTestId('plan-summary-features').getByRole('link').click();
    await expect(note(page)).toHaveText('went to /plans/features');
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
  });

  test(`sells the plan a locked page needs at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '&screen=locked');
    await expect(page.getByTestId('page-locked')).toBeVisible();
    await page.getByTestId('page-locked-upsell').click();
    await expect(page.getByTestId('upsell-plan-name')).toContainText('Station');
    await testInfo.attach('upsell', { body: await page.screenshot(), contentType: 'image/png' });
    await page.getByTestId('upsell-cta').click();
    await expect(page.getByTestId('upsell-request-sent')).toContainText('Station');
    await page.getByTestId('upsell-planos-link').click();
    await expect(page.getByTestId('upsell-modal')).toBeHidden();
    await expect(note(page)).toHaveText('went to /plans');
  });

  test(`compares the plans in a dialog at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '&screen=summary');
    await page.getByTestId('raise-compare').click();
    const dialog = page.getByTestId('plan-compare-modal');
    await expect(dialog).toContainText('Relief schedule with swaps between keepers');
    await testInfo.attach('comparison', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await page.getByTestId('plan-compare-all-plans').click();
    await expect(dialog).toBeHidden();
    await expect(note(page)).toHaveText('went to /plans');
  });
}

test('gives the cards of a row one height', async ({ page }) => {
  await open(page, 1280);
  await expect(page.getByTestId('tier-card-coast')).toBeVisible();
  const boxes = await Promise.all(['keeper', 'station', 'coast'].map((key) => page.getByTestId(`tier-card-${key}`).boundingBox()));
  expect(new Set(boxes.map((box) => Math.round(box!.y))).size).toBe(1);
  expect(new Set(boxes.map((box) => Math.round(box!.height))).size).toBe(1);
});

test('keeps every word inside the page with the text doubled at 320 px', async ({ page }, testInfo) => {
  const holds = async (name: string, buttons: readonly string[]): Promise<void> => {
    await doubleText(page);
    await testInfo.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(320);
    for (const button of buttons) await page.getByTestId(button).click({ trial: true });
  };
  await open(page, 320);
  await expect(page.getByTestId('tier-card-coast')).toBeVisible();
  await holds('doubled-page', ['tier-cta-station', 'plan-status-toggle']);
  await open(page, 320, '&screen=summary');
  await expect(page.getByTestId('plan-summary-features')).toBeVisible();
  await holds('doubled-summary', []);
  await open(page, 320, '&screen=locked');
  await expect(page.getByTestId('page-locked')).toBeVisible();
  await holds('doubled-locked', ['page-locked-upsell']);
  await page.getByTestId('page-locked-upsell').click();
  await expect(page.getByTestId('upsell-plan-name')).toBeVisible();
  await holds('doubled-upsell', ['upsell-cta', 'upsell-planos-link']);
});
