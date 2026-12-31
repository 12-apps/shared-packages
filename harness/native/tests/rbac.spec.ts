import { expect, test, type Page, type TestInfo } from '@playwright/test';

/**
 * The roles, the roster and one member of `@12-apps/rbac/react` on the native
 * build: a phone filters the roster, opens a member and comes back to the same
 * filter, and reads a refused save. Nothing they draw is wider than the phone.
 */
const PEOPLE = ['Ana Prado', 'Beatriz Fernandes de Albuquerque Nunes', 'Caio Lima'];

/**
 * How far right anything reaches that a reader could lose. The list's table
 * scrolls sideways on a phone, so what it holds is reached by scrolling it: that
 * is left out, but only while the scroller itself fits the screen. A box that
 * scrolls down too is no such scroller, and what passes its edge counts.
 */
async function reachOf(page: Page): Promise<{ boxes: number; page: number }> {
  return page.evaluate(() => {
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the point: nothing may pass the screen's own edge
    const screen = document.documentElement.clientWidth;
    const fits = (one: Element): boolean => {
      const { left, right } = one.getBoundingClientRect();
      return left >= 0 && right <= screen;
    };
    const scrollers = Array.from(document.querySelectorAll('body *')).filter((one) => {
      const { overflowX, overflowY } = getComputedStyle(one);
      return ['auto', 'scroll'].includes(overflowX) && overflowY === 'hidden' && fits(one);
    });
    const loose = Array.from(document.querySelectorAll('body *')).filter(
      (one) => !scrollers.some((scroller) => scroller !== one && scroller.contains(one)),
    );
    return {
      boxes: Math.max(...loose.map((one) => one.getBoundingClientRect().right)),
      // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the point: the page may not scroll sideways
      page: document.documentElement.scrollWidth,
    };
  });
}

async function shoot(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  await testInfo.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
  const width = page.viewportSize()?.width ?? 0;
  const reach = await reachOf(page);
  expect(reach.boxes, `${name}: the widest box`).toBeLessThanOrEqual(width);
  expect(reach.page, `${name}: the page`).toBeLessThanOrEqual(width);
}

async function openTeam(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 844 });
  await page.goto('/?view=rbac');
  await page.getByTestId('rbac-tab-team').click();
  await expect(page.getByText(PEOPLE[0] as string)).toBeVisible();
}

for (const width of [320, 390]) {
  test(`walks the roles, the roster and a member at ${String(width)} px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/?view=rbac');
    await expect(page.getByText('Voluntário de fim de semana')).toBeVisible();
    await shoot(page, testInfo, 'roles');

    await openTeam(page, width);
    await shoot(page, testInfo, 'team');
    await page.getByText(PEOPLE[1] as string).click();
    await expect(page.getByTestId('member-details-tab')).toBeVisible();
    await shoot(page, testInfo, 'member');
  });

  test(`says a refused save inside the dialog at ${String(width)} px`, async ({ page }, testInfo) => {
    await openTeam(page, width);
    await page.getByTestId('add-admin-button').click();
    const dialog = page.getByTestId('invite-dialog');
    await dialog.getByRole('textbox', { name: /e-mail/i }).fill('nova@example.com');
    await shoot(page, testInfo, 'invite');
    await dialog.getByRole('button', { name: 'Adicionar à equipe' }).click();
    const refusal = page.getByText('Seu plano não tem vaga para mais uma pessoa.');
    await expect(refusal).toBeInViewport({ ratio: 1 });
    await shoot(page, testInfo, 'refused');
  });
}

test('comes back from a member to the same search', async ({ page }) => {
  await openTeam(page, 1280);
  const search = page.getByTestId('team-search-all').getByRole('textbox').or(page.locator('input[data-testid="team-search-all"]'));
  await search.fill('caio');
  await expect(page.getByText(PEOPLE[0] as string)).toHaveCount(0);
  await page.getByText(PEOPLE[2] as string).click();
  await expect(page.getByTestId('member-details-tab')).toBeVisible();
  await page.getByTestId('rbac-back').click();
  await expect(search).toHaveValue('caio');
  await expect(page.getByText(PEOPLE[0] as string)).toHaveCount(0);
});
