import { expect, test, type Page } from '@playwright/test';

/**
 * The published native `UserAvatar`, `UserMenu`, `SocialLoginButton` and
 * `SocialLoginContainer`, rendered through react-native-web: the user's
 * initials and name, one sign-out per press, each provider in its brand, and
 * a disabled or loading provider that cannot be pressed.
 */
async function open(page: Page, section: string): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId(section)).toBeVisible();
}

test.describe('the native UserAvatar and UserMenu', () => {
  test('shows the initials, named by the name, and signs out once per press', async ({ page }) => {
    await open(page, 'section-user-avatar');
    const section = page.getByTestId('section-user-avatar');
    await expect(section.getByLabel('Maria da Silva')).toHaveText('MS');
    await expect(section.getByLabel('Foto do usuário')).toHaveText('?');
    await expect(section.getByText('joao.souza@exemplo.com.br')).toBeVisible();
    await section.getByRole('button', { name: 'Sair' }).click();
    await expect(page.getByTestId('user-menu-signed-out')).toHaveText('Saídas: 1');
    await section.screenshot({ path: 'test-results/user-avatar.png' });
  });
});

test.describe('the native SocialLoginButton and SocialLoginContainer', () => {
  test('titles the card, wears each brand, and asks the host once per press', async ({ page }) => {
    await open(page, 'section-social-login');
    const section = page.getByTestId('section-social-login');
    await expect(section.getByRole('heading', { name: 'Entrar' })).toBeVisible();
    await expect(section.getByText('ou', { exact: true })).toBeVisible();
    await expect(page.getByTestId('social-google')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    // `SOCIAL_BRAND.facebook.background`, #166fe5 (FUT-7869): white on Facebook's #1877F2 is under AA.
    await expect(page.getByTestId('social-facebook')).toHaveCSS('background-color', 'rgb(22, 111, 229)');
    await expect(page.getByTestId('social-apple')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
    await page.getByTestId('social-google').click();
    await expect(page.getByTestId('social-asked')).toHaveText('Pedidos: 1');
    await section.screenshot({ path: 'test-results/social-login.png' });
  });

  test('keeps the label as the name of an icon-only button, and holds a disabled or loading one', async ({ page }) => {
    await open(page, 'section-social-login');
    await expect(page.getByTestId('social-icon-apple')).toHaveAttribute('aria-label', 'Continuar com a Apple');
    await expect(page.getByTestId('social-icon-apple')).not.toContainText('Continuar');
    for (const id of ['social-disabled', 'social-loading']) {
      const button = page.getByTestId(id);
      await expect(button).toHaveAttribute('aria-disabled', 'true');
      await button.click({ force: true });
    }
    await expect(page.getByTestId('social-asked')).toHaveText('Pedidos: 0');
  });
});
