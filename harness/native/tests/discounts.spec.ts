import { expect, test, type Page } from '@playwright/test';

/**
 * The discounts admin of `@12-apps/discounts` on the native build (FUT-9322),
 * from the PUBLISHED tarball: the list, its search and its bulk actions, the
 * form from its first step to the save, and what a refusal says.
 */

/**
 * The right edge of the widest thing drawn. Two things stand past it on
 * purpose: the grid's columns, which scroll sideways in their own box, and the
 * selection bar's measuring copies, which ui parks 10,000 px away.
 */
const rightEdge = (page: Page): Promise<number> =>
  page.locator('body *').evaluateAll((all) =>
    Math.max(
      ...all
        .filter((one) => !one.parentElement?.closest('[data-testid="discounts-grid-scroll"]'))
        .map((one) => one.getBoundingClientRect().right)
        .filter((right) => right < 5000),
    ),
  );

const open = async (page: Page, width: number, query = ''): Promise<void> => {
  await page.setViewportSize({ width, height: 844 });
  await page.goto(`/?view=discounts${query}`);
};

const note = (page: Page) => page.getByTestId('discounts-note');
const REFUSED = 'O servidor está ocupado. Tente de novo em um minuto.';

/** Doubles every text drawn so far, as a phone does whose font size is at its largest. */
const doubleText = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const all = Array.from(document.querySelectorAll<HTMLElement>('[dir="auto"], [dir="auto"] span'));
    const sizes = all.map((one) => {
      const { fontSize, lineHeight } = getComputedStyle(one);
      return { font: Number.parseFloat(fontSize) * 2, line: Number.parseFloat(lineHeight) * 2 };
    });
    all.forEach((one, index) => {
      const { font, line } = sizes[index]!;
      one.style.setProperty('font-size', `${String(font)}px`, 'important');
      if (!Number.isNaN(line)) one.style.setProperty('line-height', `${String(line)}px`, 'important');
    });
  });

for (const width of [320, 390]) {
  test(`lists the rules and finds one at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width);
    await expect(page.getByText('10% de boas-vindas')).toBeVisible();
    await testInfo.attach('list', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await page.getByTestId('discounts-search-all-collapsed').click();
    await page.getByTestId('discounts-search-all').fill('agosto');
    await expect(page.getByText('10% de boas-vindas')).toHaveCount(0);
    await expect(page.getByText('Bebidas em agosto')).toBeVisible();
    await expect(page.locator('[class*="Mui"]')).toHaveCount(0);
  });

  test(`creates a discount, step by step, at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width);
    await page.getByTestId('new-discount-button').click();
    await page.getByTestId('total-form-field-name').fill('Happy hour');
    await testInfo.attach('form', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await page.getByTestId('discount-step-1-next').click();
    await page.getByTestId('discount-step-2-next').click();
    await page.getByTestId('total-form-field-percentOff').fill('10');
    await page.getByTestId('discount-step-3-next').click();
    await page.getByTestId('discount-step-4-next').click();
    await testInfo.attach('form-done', { body: await page.screenshot(), contentType: 'image/png' });
    await page.getByTestId('discount-form-submit').click();
    await expect(note(page)).toContainText('"name":"Happy hour"');
    await expect(note(page)).toContainText('"percentOffBp":1000');
    await expect(page.getByTestId('discount-form')).toHaveCount(0);
  });

  // A press reaches a button only when nothing is drawn over it: each of the question's three is pressed.
  test(`asks before it drops a changed form at ${String(width)} px`, async ({ page }, testInfo) => {
    const name = page.getByTestId('total-form-field-name');
    const question = page.getByTestId('discount-leave-confirm');
    const askToLeave = async (): Promise<void> => {
      await page.getByTestId('discount-dialog').getByLabel('Fechar').click();
      await expect(question).toBeVisible();
    };
    await open(page, width);
    await page.getByTestId('new-discount-button').click();
    await name.fill('Happy hour');
    await askToLeave();
    await testInfo.attach('leave', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await page.getByTestId('discount-leave-confirm-confirm-button').click();
    await expect(question).toHaveCount(0);
    await expect(name).toHaveValue('Happy hour');
    for (const leaves of ['cancel-button', 'close-button']) {
      await askToLeave();
      await page.getByTestId(`discount-leave-confirm-${leaves}`).click();
      await expect(question).toHaveCount(0);
      await expect(page.getByTestId('discount-dialog')).toHaveCount(0);
      await page.getByTestId('new-discount-button').click();
      await expect(name).toHaveValue('');
      await name.fill('Happy hour');
    }
    await expect(note(page)).toHaveText('nothing yet');
  });

  test(`deletes a discount once it is confirmed at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width);
    await page.getByTestId('discount-actions-welcome').click();
    await page.getByTestId('discount-action-delete').click();
    const dialog = page.getByTestId('discount-delete-confirm');
    await expect(dialog).toBeVisible();
    await testInfo.attach('delete', { body: await page.screenshot(), contentType: 'image/png' });
    await expect(note(page)).toHaveText('nothing yet');
    await dialog.getByTestId('discount-delete-confirm-confirm-button').click();
    await expect(note(page)).toContainText('DELETE /welcome');
    await expect(page.getByText('10% de boas-vindas')).toHaveCount(0);
  });

  test(`extends several discounts to a day at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width);
    await page.getByTestId('discounts-grid-select-all').click();
    await page.getByTestId('discounts-bulk-actions').click();
    await testInfo.attach('bulk-menu', { body: await page.screenshot(), contentType: 'image/png' });
    await page.getByRole('menuitem', { name: 'Estender validade' }).click();
    const dialog = page.getByTestId('discount-bulk-extend-dialog');
    await expect(dialog).toBeVisible();
    await page.getByTestId('bulk-extend-mode-item-date').click();
    await page.getByTestId('bulk-extend-date').fill('31122099');
    await expect(page.getByTestId('bulk-extend-date')).toHaveValue('31/12/2099');
    await testInfo.attach('extend', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await page.getByTestId('discount-bulk-extend-confirm').click();
    await expect(note(page)).toContainText('"endsOn":"2099-12-31"');
    await expect(page.getByTestId('discounts-report')).toHaveText(`2 ok, ${REFUSED}`);
  });
}

test('says that a delete was refused, and keeps the discount', async ({ page }, testInfo) => {
  await open(page, 390, '&state=refused');
  await page.getByTestId('discount-actions-welcome').click();
  await page.getByTestId('discount-action-delete').click();
  await page.getByTestId('discount-delete-confirm-confirm-button').click();
  await expect(page.getByTestId('discount-delete-confirm-error-message')).toHaveText(REFUSED);
  await testInfo.attach('refused', { body: await page.screenshot(), contentType: 'image/png' });
  await expect(page.getByTestId('discounts-grid-cell-0-name')).toContainText('10% de boas-vindas');
});

test('says that the list could not be read, and offers to read it again', async ({ page }, testInfo) => {
  await open(page, 390, '&state=fails');
  await expect(page.getByText(REFUSED)).toBeVisible();
  await expect(page.getByText('Tentar novamente')).toBeVisible();
  await testInfo.attach('fails', { body: await page.screenshot(), contentType: 'image/png' });
});

test('says that the store has no discount yet, in the host’s words', async ({ page }) => {
  await open(page, 390, '&state=empty&locale=en-US');
  await expect(page.getByText('No discounts yet.')).toBeVisible();
});

test('keeps the list and the form inside a 320 px phone with the text doubled', async ({ page }, testInfo) => {
  await open(page, 320);
  await expect(page.getByText('10% de boas-vindas')).toBeVisible();
  await doubleText(page);
  await testInfo.attach('doubled-list', { body: await page.screenshot(), contentType: 'image/png' });
  expect(await rightEdge(page)).toBeLessThanOrEqual(320);
  await open(page, 320); // read again, so that no text is doubled twice
  await page.getByTestId('new-discount-button').click();
  await expect(page.getByTestId('total-form-field-name')).toBeVisible();
  await doubleText(page);
  await testInfo.attach('doubled-form', { body: await page.screenshot(), contentType: 'image/png' });
  expect(await rightEdge(page)).toBeLessThanOrEqual(320);
});
