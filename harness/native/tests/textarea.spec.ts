import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * The published native `Textarea`, rendered through react-native-web.
 *
 * A box is as tall as its rows: the size's line height times the rows, its
 * inset above and below (`Textarea.metrics.ts`) and the resting 1px border.
 * The growth asserted here is the browser's `field-sizing`; a device grows its
 * own `TextInput`, which this harness cannot show (`NATIVE-NOTES.md`).
 */
const FOUR_ROWS = { xs: 70, sm: 82, md: 98, lg: 110, xl: 122 } as const;

const height = async (box: Locator): Promise<number> => (await box.boundingBox())?.height ?? 0;

async function openTextareas(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('section-textarea')).toBeVisible();
}

test.describe('the native Textarea', () => {
  test('opens at four rows of each size', async ({ page }) => {
    await openTextareas(page);
    for (const [size, expected] of Object.entries(FOUR_ROWS)) {
      expect(await height(page.getByTestId(`textarea-size-${size}`)), size).toBe(expected);
    }
    await page.getByTestId('section-textarea').screenshot({ path: 'test-results/form-textarea.png' });
  });

  test('reports what is typed through event.target.value, grows with it and shrinks back', async ({ page }) => {
    await openTextareas(page);
    const box = page.getByTestId('textarea-basic');
    await box.fill('um\ndois\ntrês\nquatro\ncinco\nseis');
    await expect(page.getByTestId('textarea-basic-value')).toContainText('seis');
    await expect.poll(() => height(box)).toBeGreaterThan(FOUR_ROWS.md);
    await box.fill('');
    await expect.poll(() => height(box)).toBe(FOUR_ROWS.md);
  });

  test('autosize opens at minRows and stops at maxRows', async ({ page }) => {
    await openTextareas(page);
    const box = page.getByTestId('textarea-autosize');
    expect(await height(box)).toBe(60);
    await box.fill('um\ndois\ntrês\nquatro\ncinco\nseis');
    await expect.poll(() => height(box)).toBe(79);
  });

  test('a press on the label puts the keyboard in the box', async ({ page }) => {
    await openTextareas(page);
    await page.getByTestId('section-textarea').getByText('Observações').click();
    await page.keyboard.type('sem cebola');
    await expect(page.getByTestId('textarea-basic-value')).toHaveText('Observação: sem cebola');
  });

  test('shows its error and refuses input when disabled', async ({ page }) => {
    await openTextareas(page);
    await expect(page.getByTestId('section-textarea').getByText('Escreva o motivo')).toHaveCSS(
      'color',
      'rgb(211, 47, 47)',
    );
    await expect(page.getByTestId('textarea-disabled')).toBeDisabled();
  });
});
