import { expect, test, type Page } from '@playwright/test';

/**
 * The mail preview page of `@12-apps/notifications/email/previews/react` as
 * Metro resolved it from the PUBLISHED tarball under the `react-native`
 * condition: every state of the page, in both themes, with nothing on the
 * console. `react-native-webview` has no browser build, so its own "not
 * supported" line stands in for the mail and this reads the frame around it.
 */
const API = '/api/platform/email-previews';
const FAMILIES = ['account', 'billing', 'orders', 'team'];
const ITEMS = FAMILIES.flatMap((family) =>
  Array.from({ length: 5 }, (_, index) => ({
    id: `${family}.m${index + 1}`,
    key: `${family}.m${index + 1}`,
    family,
    owner: `@12-apps/${family}`,
    subject: `Message ${index + 1} of ${family}`,
  })),
);
const LONG_WORD = 'semespaco'.repeat(30);

/** The two reads, answered here; `down` makes both refuse until it is cleared. */
async function serve(page: Page): Promise<{ down: boolean }> {
  const state = { down: false };
  await page.route(`**${API}**`, (route) => {
    if (state.down) return route.fulfill({ status: 503, json: { error: 'The catalogue is not available.' } });
    const url = new URL(route.request().url());
    const locale = url.searchParams.get('locale') || 'en-US';
    const id = decodeURIComponent(url.pathname.slice(API.length + 1));
    if (!id) {
      const coverage = { missing: ['account.invite'], orphan: ['orders.legacy'] };
      return route.fulfill({ json: { data: { locale, locales: ['en-US', 'pt-BR'], items: ITEMS, coverage } } });
    }
    const item = ITEMS.find((row) => row.id === id);
    const html = `<!doctype html><html><body><p>${LONG_WORD}</p></body></html>`;
    const detail = { ...item, subject: `${locale} ${id}`, locale, html, text: `One step left.\n${LONG_WORD}` };
    return route.fulfill({ json: { data: detail } });
  });
  return state;
}

/** Whether nothing on the page reaches past its right edge. */
const fits = (page: Page) =>
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the point: nothing overflows the width under test, which the test itself sets.
  page.getByTestId('app-root').evaluate((root) => root.scrollWidth <= root.clientWidth);

/** The page with one message open, at this width. */
async function openMessage(page: Page, width: number): Promise<void> {
  await serve(page);
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/?view=email-previews');
  await page.getByTestId('email-preview-row-account.m2').click();
  await expect(page.getByTestId('email-preview-frame')).toBeVisible();
}

/** The "Mobile" frame and the bordered box around it, as laid out. */
async function mobileFrame(page: Page): Promise<{ left: number; right: number; width: number; box: { left: number; right: number } }> {
  await page.getByTestId('email-preview-width-item-mobile').click();
  await expect(page.getByTestId('email-preview-width-item-mobile')).toHaveAttribute('aria-pressed', 'true');
  return page.getByTestId('email-preview-frame').evaluate((frame) => {
    const edges = (element: Element) => {
      const { left, right, width } = element.getBoundingClientRect();
      return { left, right, width };
    };
    return { ...edges(frame), box: edges(frame.parentElement!) };
  });
}

for (const mode of ['light', 'dark'] as const) {
  test(`the native mail preview page reads a message, ${mode}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await serve(page);
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto(`/?view=email-previews&mode=${mode}`);

    await expect(page.getByTestId('email-preview-coverage')).toContainText('account.invite');
    await expect(page.getByTestId('email-preview-empty')).toBeVisible();
    await expect(page.locator('iframe, pre, table')).toHaveCount(0);

    await page.getByTestId('email-preview-filter').fill('nothing has this');
    await expect(page.getByTestId('email-preview-no-matches')).toBeVisible();
    await page.getByTestId('email-preview-filter').fill('');

    await page.getByTestId('email-preview-row-account.m2').click();
    await expect(page.getByTestId('email-preview-subject')).toHaveText('en-US account.m2');
    await expect(page.getByTestId('email-preview-frame')).toBeVisible();
    await page.getByTestId('email-preview-width-item-mobile').click();
    await expect(page.getByTestId('email-preview-frame')).toBeVisible();
    expect(await fits(page)).toBe(true);

    for (const tab of ['text', 'source'] as const) {
      await page.getByTestId(`email-preview-tabs-item-${tab}`).click();
      await expect(page.getByTestId(`email-preview-${tab}`)).toContainText(LONG_WORD);
      expect(await fits(page)).toBe(true);
    }

    await page.getByTestId('email-preview-locale-item-pt-BR').click();
    await expect(page.getByTestId('email-preview-subject')).toHaveText('pt-BR account.m2');
    expect(errors).toEqual([]);
  });
}

test('the native mail preview page says what failed and tries again', async ({ page }) => {
  const api = await serve(page);
  api.down = true;
  await page.goto('/?view=email-previews');
  await expect(page.getByTestId('email-preview-error')).toContainText('The catalogue is not available.');
  api.down = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByTestId('email-preview-row-account.m1')).toBeVisible();
});

for (const width of [320, 390]) {
  test(`native: the Mobile frame lies whole inside its box on a ${width} px screen`, async ({ page }) => {
    await openMessage(page, width);
    const frame = await mobileFrame(page);
    expect(frame.left).toBeGreaterThanOrEqual(frame.box.left);
    expect(frame.right).toBeLessThanOrEqual(frame.box.right);
  });
}

for (const textSize of [16, 20, 24]) {
  test(`native: the Mobile frame is 390 px wide at a text size of ${textSize}`, async ({ page }) => {
    await openMessage(page, 1280);
    await page.addStyleTag({ content: `html { font-size: ${textSize}px }` });
    expect((await mobileFrame(page)).width).toBe(390);
  });
}
