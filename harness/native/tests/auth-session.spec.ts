import { expect, test } from '@playwright/test';

/** FUT-7308: the session of `@12-apps/auth/react/session` on the native build, each way a sign-in ends. */
test('a sign-in through the host opens, comes back and reads the session, and a sign-out ends it', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('section-auth-session').scrollIntoViewIfNeeded();
  await expect(page.getByTestId('auth-who')).toHaveText('unauthenticated');

  await page.getByTestId('auth-cancelled').click();
  await expect(page.getByTestId('auth-cancelled-said')).toHaveText('came back');
  await expect(page.getByTestId('auth-who')).toHaveText('unauthenticated');

  await page.getByTestId('auth-failed').click();
  await expect(page.getByTestId('auth-failed-said')).toHaveText('refused');
  await expect(page.getByTestId('auth-who')).toHaveText('unauthenticated');

  await page.getByTestId('auth-signed-in').click();
  await expect(page.getByTestId('auth-signed-in-said')).toHaveText('came back');
  await expect(page.getByTestId('auth-who')).toHaveText('Ana');

  await page.getByTestId('auth-sign-out').click();
  await expect(page.getByTestId('auth-who')).toHaveText('unauthenticated');
});
