import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * The published native `CodeEditor`, rendered through react-native-web.
 *
 * It has no Monaco: a monospace multiline field lies over a transparent copy
 * of its lines, and the gutter's numbers sit on that copy's rows
 * (`CodeEditor.metrics.ts`: line height 1.5 at fontSize 14 is 21px a row).
 * Whether a device's own `TextInput` lands on those rows the same way is not
 * proven here (`NATIVE-NOTES.md`).
 */
const ROW = 21;

const top = async (node: Locator): Promise<number> => (await node.boundingBox())?.y ?? 0;

async function openEditors(page: Page, width = 420): Promise<Locator> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/');
  const section = page.getByTestId('section-code-editor');
  await expect(section).toBeVisible();
  await section.scrollIntoViewIfNeeded();
  return section;
}

const field = (page: Page): Locator => page.getByTestId('harness-code-editor-wrapper').locator('textarea');
const gutterNumber = (page: Page, n: number): Locator =>
  page.getByTestId('harness-code-editor-wrapper').getByText(String(n), { exact: true });

test.describe('the native CodeEditor', () => {
  test('numbers each line on the row its text is drawn on', async ({ page }) => {
    await openEditors(page);
    await expect(page.getByTestId('harness-code-language-badge')).toContainText('json');
    for (const n of [1, 2, 3, 4, 5]) await expect(gutterNumber(page, n)).toBeVisible();
    const first = await top(gutterNumber(page, 1));
    expect(Math.round((await top(gutterNumber(page, 3))) - first)).toBe(2 * ROW);
    expect(Math.round((await top(gutterNumber(page, 5))) - first)).toBe(4 * ROW);
    const typed = await field(page).evaluate((node) => {
      const style = getComputedStyle(node);
      return { lineHeight: style.lineHeight, textTop: node.getBoundingClientRect().y + parseFloat(style.paddingTop) };
    });
    expect(typed.lineHeight).toBe(`${ROW}px`);
    expect(Math.abs(typed.textTop - first)).toBeLessThanOrEqual(1);
  });

  test('reports what is typed and numbers the new line', async ({ page }) => {
    await openEditors(page);
    await field(page).click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type('\n// fim');
    await expect(page.getByTestId('harness-code-lines')).toHaveText('Linhas: 6');
    await expect(gutterNumber(page, 6)).toBeVisible();
  });

  test('keeps the editor inside a phone, wrapped or not', async ({ page }) => {
    await openEditors(page, 320);
    const rightEdge = async (): Promise<number> => {
      const box = await page.getByTestId('harness-code').boundingBox();
      return (box?.x ?? 0) + (box?.width ?? Number.POSITIVE_INFINITY);
    };
    expect(await rightEdge()).toBeLessThanOrEqual(320);
    const wrap = page.getByTestId('harness-code-wrap-btn');
    await expect(wrap).toHaveAttribute('aria-pressed', 'false');
    await wrap.click();
    await expect(wrap).toHaveAttribute('aria-pressed', 'true');
    expect(await rightEdge()).toBeLessThanOrEqual(320);
    await page.getByTestId('section-code-editor').screenshot({ path: 'test-results/form-code-editor-320.png' });
  });

  test('goes full screen from its button and comes back on Escape with the text kept', async ({ page }) => {
    await openEditors(page, 390);
    await field(page).fill('{ "ok": true }');
    await page.getByTestId('harness-code-fullscreen-btn').click();
    await expect.poll(async () => (await page.getByTestId('harness-code').boundingBox())?.height ?? 0).toBeGreaterThan(800);
    await expect(field(page)).toHaveValue('{ "ok": true }');
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await page.getByTestId('harness-code').boundingBox())?.height ?? 0).toBeLessThan(400);
    await expect(field(page)).toHaveValue('{ "ok": true }');
  });

  test('an empty read-only editor shows its placeholder and refuses input', async ({ page }) => {
    await openEditors(page);
    await expect(page.getByTestId('harness-code-empty-placeholder')).toHaveText('SELECT * FROM pedidos');
    const empty = page.getByTestId('harness-code-empty-editor-wrapper').locator('textarea');
    await expect(empty).toHaveAttribute('readonly', '');
    await empty.click({ force: true });
    await page.keyboard.type('x');
    await expect(empty).toHaveValue('');
  });
});
