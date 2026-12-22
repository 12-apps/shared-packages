import { expect, test, type Page } from '@playwright/test';

/**
 * FUT-7736's connections card, read off the PUBLISHED `@12-apps/marketplace/react`
 * (`src/pages/marketplace-connections.tsx`): one row per marketplace, the ⋮
 * menu, and Desconectar that archives at once and offers Desfazer. Each state
 * is reached by clicking, the way a person reaches it.
 */

/** A console error or an uncaught exception on this page is a failure of its own. */
const problems: string[] = [];

test.beforeEach(({ page }) => {
  problems.length = 0;
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
});

test.afterEach(() => {
  expect(problems).toEqual([]);
});

const row = (page: Page, provider: string) => page.getByTestId(`marketplace-connection-${provider}`);

async function disconnect(page: Page, provider: string): Promise<void> {
  await page.getByTestId(`marketplace-connection-${provider}-menu`).click();
  await page.getByTestId(`marketplace-connection-${provider}-disconnect`).click();
}

test('draws one row per marketplace, each in its state', async ({ page }) => {
  await page.goto('/#/marketplace-connections');
  await expect(page.getByTestId('marketplace-connections')).toBeVisible();
  await expect(row(page, 'IFOOD')).toHaveAttribute('data-connected', 'true');
  await expect(page.getByTestId('marketplace-connection-IFOOD-state')).toBeVisible();
  await expect(page.getByTestId('marketplace-connection-RAPPI-refused')).toBeVisible();
  await expect(page.getByTestId('marketplace-connection-NINETY_NINE_FOOD-awaits-merchant')).toBeVisible();
  await expect(page.getByTestId('marketplace-connection-KEETA-soon')).toBeVisible();
  await expect(page.getByTestId('marketplace-connection-KEETA-connect')).toBeDisabled();
  await expect(page.getByTestId('marketplace-connections-permission')).toBeVisible();
});

test('the ⋮ trigger is a 40px square', async ({ page }) => {
  await page.goto('/#/marketplace-connections');
  const box = await page.getByTestId('marketplace-connection-IFOOD-menu').boundingBox();
  expect(box?.width).toBe(40);
  expect(box?.height).toBe(40);
});

test('Desconectar archives at once, and Desfazer brings the connection back', async ({ page }) => {
  await page.goto('/#/marketplace-connections');
  await disconnect(page, 'IFOOD');
  await expect(page.getByTestId('marketplace-disconnected-toast')).toContainText('iFood');
  await expect(page.getByTestId('marketplace-connection-IFOOD-connect')).toBeVisible();
  await expect(row(page, 'IFOOD')).toHaveAttribute('data-connected', 'false');

  await page.getByTestId('marketplace-disconnected-toast-action').click();
  await expect(page.getByTestId('marketplace-connection-IFOOD-menu')).toBeVisible();
  await expect(row(page, 'IFOOD')).toHaveAttribute('data-connected', 'true');
});

test('a refused archive changes nothing, says so, and reaches the host reporter', async ({ page }) => {
  await page.goto('/#/marketplace-connections?fail=1');
  await disconnect(page, 'IFOOD');
  await expect(page.getByTestId('marketplace-connection-failed')).toBeVisible();
  await expect(page.getByTestId('marketplace-harness-reported')).toHaveText('reported: 1');
  await expect(row(page, 'IFOOD')).toHaveAttribute('data-connected', 'true');
});

test('the dark palette draws the same rows', async ({ page }) => {
  await page.goto('/#/marketplace-connections?mode=dark');
  await expect(row(page, 'IFOOD')).toHaveAttribute('data-connected', 'true');
  await expect(page.getByTestId('marketplace-connection-KEETA-soon')).toBeVisible();
});

/** The ` · ` before the copy action, and whether it is drawn. */
const separatorShown = (page: Page): Promise<boolean> =>
  page.getByTestId('marketplace-connection-IFOOD-copy').evaluate((copy) => {
    const separator = copy.previousElementSibling;
    return separator !== null && separator.textContent === ' · ' && getComputedStyle(separator).display !== 'none';
  });

test('on a phone the copy action takes a 40px line of its own, and the separator leaves', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/marketplace-connections');
  const copy = await page.getByTestId('marketplace-connection-IFOOD-copy').boundingBox();
  const state = await page.getByTestId('marketplace-connection-IFOOD-copy').evaluate((element) => element.parentElement?.getBoundingClientRect().top ?? 0);
  expect(copy?.height).toBe(40);
  // Its own line: it starts below the meta's first line, never beside it.
  expect(copy?.y ?? 0).toBeGreaterThan(state);
  expect(await separatorShown(page)).toBe(false);
});

test('with a mouse at 1280 the copy action follows the meta inline, after the separator', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#/marketplace-connections');
  const copy = page.getByTestId('marketplace-connection-IFOOD-copy');
  const box = await copy.boundingBox();
  // A DOMRect's fields are getters, so the bottom edge comes back as a number.
  const lineBottom = await copy.evaluate((element) => element.parentElement?.getBoundingClientRect().bottom ?? 0);
  expect(box?.height ?? 40).toBeLessThan(40);
  // One line of text: the action sits inside the meta line's own height.
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(lineBottom + 1);
  expect(await separatorShown(page)).toBe(true);
});
