import { expect, test, type Page } from '@playwright/test';

/**
 * FUT-9320: the screens of `@12-apps/auth/react` as Metro resolved them from the
 * PUBLISHED tarball under the `react-native` condition, with nothing on the console.
 */
async function open(page: Page, mode = 'light'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(`/?view=auth-screens&mode=${mode}`);
  await expect(page.getByTestId('delete-account-submit')).toBeVisible();
  return errors;
}

for (const [width, mode] of [[320, 'light'], [390, 'dark'], [1280, 'light']] as const) {
  test(`every auth screen fits a ${width} px screen, ${mode}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors = await open(page, mode);
    for (const id of ['login-submit', 'password-security-card', 'page-auth-settings', 'access-card', 'delete-account-view']) {
      const box = await page.getByTestId(id).boundingBox();
      expect(box?.x ?? -1, id).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? Infinity), id).toBeLessThanOrEqual(width);
    }
    // The words of a notice's link, which may take more lines but never leave the card.
    const card = await page.getByTestId('delete-account-view').boundingBox();
    const words = await page.getByText('Usar ou pedir devolução').boundingBox();
    expect((words?.x ?? 0) + (words?.width ?? Infinity)).toBeLessThanOrEqual((card?.x ?? 0) + (card?.width ?? 0));
    await page.screenshot({ path: `test-results/auth-screens-${width}-${mode}.png`, fullPage: true });
    expect(errors).toEqual([]);
  });
}

test('a sign-in, a link of the deletion and the deletion itself go through the host', async ({ page }) => {
  const errors = await open(page);
  const said = page.getByTestId('auth-screens-said');

  await page.getByTestId('login-email').fill('ana@example.com');
  await page.getByTestId('login-password').fill('segredo1');
  await page.getByTestId('login-submit').click();
  await expect(said).toHaveText('signed in');

  await page.getByRole('link', { name: 'Usar ou pedir devolução' }).click();
  await expect(said).toHaveText('/creditos');

  await page.getByLabel('Sua senha', { exact: true }).fill('segredo1');
  await page.getByTestId('delete-account-submit').click();
  await expect(said).toHaveText('/');
  expect(errors).toEqual([]);
});
