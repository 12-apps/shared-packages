import { expect, test, type Page } from '@playwright/test';

/**
 * What only a real layout can show on the management screen: a raised label is
 * drawn above its field's box, and an address has no space to break at. jsdom
 * measures neither, so both are read off the PUBLISHED build here.
 */
const LONG_ADDRESS = 'mariana.albuquerque@distribuidoranordeste.com.br';
const LONG_WORD = 'semespaco'.repeat(8);

/** Every string of the page that comes from data, as one unbroken word. */
const LONG_FLAGS = {
  flags: [{ key: LONG_WORD, label: LONG_WORD, description: LONG_WORD, grantCount: 1, enabledCount: 1 }],
  orphans: [{ flagKey: LONG_WORD, grantCount: 1 }],
};
const LONG_GRANT = {
  userId: 'u-long',
  email: LONG_ADDRESS,
  name: LONG_WORD,
  flagKey: LONG_WORD,
  enabled: true,
  note: LONG_WORD,
  grantedBy: LONG_ADDRESS,
  updatedAt: '2026-08-20T12:00:00.000Z',
};

/**
 * How far the field's label text starts below the top of the box that scrolls
 * it, once the label's own transition has ended; negative is cut.
 */
const labelInsideBody = (page: Page) =>
  page.getByTestId('ff-add-email').evaluate(async (field) => {
    const label = document.querySelector(`label[for="${field.id}"]`);
    let body = field.parentElement;
    while (body && getComputedStyle(body).overflowY !== 'auto') body = body.parentElement;
    if (!label || !body) throw new Error('no label, or no box that scrolls the field');
    await Promise.all(label.getAnimations().map((animation) => animation.finished));
    const text = document.createRange();
    text.selectNodeContents(label);
    return text.getBoundingClientRect().top - body.getBoundingClientRect().top;
  });

/** Every text that ends past the right edge of its own block: a flag's row, a person's, or the orphans'. */
const textPastItsBlock = (page: Page) =>
  page.getByTestId('page-feature-flags').evaluate((root) => {
    const past: string[] = [];
    for (const block of root.querySelectorAll('button[data-testid^="ff-flag-"], [data-testid="ff-grant-u-long"], [data-testid="ff-orphans"]')) {
      const edge = block.getBoundingClientRect().right;
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = document.createRange();
        text.selectNodeContents(walker.currentNode);
        if (text.getBoundingClientRect().right > edge) past.push(walker.currentNode.textContent ?? '');
      }
    }
    return past;
  });

for (const width of [320, 1280] as const) {
  test(`the first field's raised label is not cut by the panel at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('#/feature-flags');
    await page.getByTestId('ff-flag-delivery-beta').click();
    // `fill` focuses the field too, so the label is raised and in its focused look.
    await page.getByTestId('ff-add-email').fill('clara@harness.dev');
    await expect(page.locator('label', { hasText: 'E-mail' })).toHaveAttribute('data-shrink', 'true');
    expect(await labelInsideBody(page)).toBeGreaterThanOrEqual(0);
  });
}

test('a long address and note stay inside their block at 320', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.route('**/api/platform/feature-flags', (route) => route.fulfill({ json: LONG_FLAGS }));
  await page.route('**/api/platform/feature-flags/*/grants?*', (route) =>
    route.fulfill({ json: { items: [LONG_GRANT], page: 1, perPage: 20, total: 1 } }),
  );
  await page.goto('#/feature-flags');
  await page.getByTestId(`ff-flag-${LONG_WORD}`).click();
  await expect(page.getByTestId('ff-grant-u-long')).toContainText(LONG_ADDRESS);
  await expect(page.getByTestId('ff-orphans')).toContainText(LONG_WORD);
  expect(await textPastItsBlock(page)).toEqual([]);
});
