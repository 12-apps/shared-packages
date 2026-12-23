import { expect, test, type Page } from '@playwright/test';

/**
 * What only a real layout can show on the mail preview console: where the list
 * sits while the page scrolls, how wide the "Mobile" frame is, and whether
 * anything is wider than the screen.
 * jsdom lays nothing out, so both are read off the PUBLISHED build here.
 */
const API = '/api/platform/email-previews';
const LONG_WORD = 'semespaco'.repeat(30);
const ITEMS = Array.from({ length: 24 }, (_, index) => ({
  id: `account.m${index + 1}`,
  key: `account.m${index + 1}`,
  family: 'account',
  owner: '@12-apps/auth',
  subject: `Message ${index + 1}`,
}));

/** The console with one long message open, at this width. */
async function openMessage(page: Page, width: number): Promise<void> {
  await page.route(`**${API}**`, (route) => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.slice(API.length + 1));
    const html = `<!doctype html><html><body><p>${LONG_WORD}</p></body></html>`;
    const data = id
      ? { ...ITEMS[0], id, locale: 'en-US', html, text: LONG_WORD }
      : { locale: 'en-US', locales: ['en-US', 'pt-BR'], items: ITEMS, coverage: { missing: [], orphan: [] } };
    return route.fulfill({ json: { data } });
  });
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/#/email-previews');
  await page.getByTestId('email-preview-row-account.m2').click();
  await expect(page.getByTestId('email-preview-frame')).toBeVisible();
  await page.getByTestId('email-preview-view').evaluate((view) => view.scrollIntoView({ block: 'end' }));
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

test('below the list, the message is never covered by it', async ({ page }) => {
  await openMessage(page, 390);
  const [filter, view] = await Promise.all(
    ['email-preview-filter', 'email-preview-view'].map((id) => page.getByTestId(id).boundingBox()),
  );
  // The whole list is 680 px tall at most and ends above the message: had it
  // stuck to the top of the screen, its filter would be beside the message.
  expect((filter?.y ?? 0) + (filter?.height ?? 0)).toBeLessThan(view?.y ?? 0);
  await expect(page.getByTestId('email-preview-filter')).not.toBeInViewport();
});

test('beside the list, the filter stays on the screen while the message is read', async ({ page }) => {
  await openMessage(page, 1280);
  await expect(page.getByTestId('email-preview-filter')).toBeInViewport();
});

test('no view of a message is wider than a 320 px screen', async ({ page }) => {
  await openMessage(page, 320);
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the point: nothing overflows the width under test, which the test itself sets.
  const fits = () => page.getByTestId('page-email-previews').evaluate((root) => root.scrollWidth <= root.clientWidth);
  await page.getByTestId('email-preview-width-item-mobile').click();
  expect(await fits()).toBe(true);
  for (const tab of ['text', 'source'] as const) {
    await page.getByTestId(`email-preview-tabs-item-${tab}`).click();
    await expect(page.getByTestId(`email-preview-${tab}`)).toContainText(LONG_WORD);
    expect(await fits()).toBe(true);
  }
});

for (const width of [320, 390]) {
  test(`the Mobile frame lies whole inside its box on a ${width} px screen`, async ({ page }) => {
    await openMessage(page, width);
    const frame = await mobileFrame(page);
    expect(frame.left).toBeGreaterThanOrEqual(frame.box.left);
    expect(frame.right).toBeLessThanOrEqual(frame.box.right);
  });
}

for (const textSize of [16, 20, 24]) {
  test(`the Mobile frame is 390 px wide at a text size of ${textSize}`, async ({ page }) => {
    await openMessage(page, 1280);
    await page.addStyleTag({ content: `html { font-size: ${textSize}px }` });
    expect((await mobileFrame(page)).width).toBe(390);
  });
}
