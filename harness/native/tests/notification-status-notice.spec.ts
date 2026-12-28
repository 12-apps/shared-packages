import { expect, test, type Page } from '@playwright/test';

/**
 * The published native `NotificationStatusNotice`, rendered through
 * react-native-web: a polite status over the native `Alert`, an enable action
 * that asks the host once, and the unblock steps behind a disclosure.
 */
async function openNotices(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('section-notification-status-notice')).toBeVisible();
}

test.describe('the native NotificationStatusNotice', () => {
  test('is a polite status that names its status', async ({ page }) => {
    await openNotices(page);
    for (const status of ['enabled', 'disabled', 'blocked', 'unavailable']) {
      const notice = page.getByTestId(`notice-${status}`);
      await expect(notice).toHaveAttribute('role', 'status');
      await expect(notice).toHaveAttribute('aria-live', 'polite');
      await expect(notice).toHaveAttribute('data-status', status);
    }
    await expect(page.getByTestId('notice-enabled').getByRole('button')).toHaveCount(0);
    await page.getByTestId('section-notification-status-notice').screenshot({
      path: 'test-results/feedback-notification-status-notice.png',
    });
  });

  test('asks the host once per press, and not while pending', async ({ page }) => {
    await openNotices(page);
    await page.getByTestId('notice-disabled-enable').click();
    await expect(page.getByTestId('notice-asked')).toHaveText('Pedidos: 1');
    const pending = page.getByTestId('notice-pending-enable');
    await expect(pending).toHaveAttribute('aria-disabled', 'true');
    await pending.click({ force: true });
    await expect(page.getByTestId('notice-asked')).toHaveText('Pedidos: 1');
  });

  test('opens and closes the unblock steps, in order', async ({ page }) => {
    await openNotices(page);
    const toggle = page.getByTestId('notice-blocked-steps-toggle');
    const steps = page.getByTestId('notice-blocked-steps');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(steps).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(steps).toBeVisible();
    await expect(steps.locator('li')).toHaveText([
      'Abra as configurações do site.',
      'Toque em Notificações.',
      'Escolha Permitir.',
    ]);
    await toggle.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(steps).toBeHidden();
  });
});
