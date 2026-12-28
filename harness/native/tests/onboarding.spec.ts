import { expect, test, type Page } from '@playwright/test';

/**
 * The published native `SectionOnboarding` and `StepCardList`, rendered
 * through react-native-web: the onboarding's three states and its in-place
 * form, and the step cards' answer, reopen and arrival focus.
 */
async function open(page: Page, section: string): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId(section)).toBeVisible();
}

test.describe('the native SectionOnboarding', () => {
  test('names its state, and reveals the form in place from the hero', async ({ page }) => {
    await open(page, 'section-section-onboarding');
    await expect(page.getByTestId('onboarding-hero')).toHaveAttribute('data-status', 'unconfigured');
    await expect(page.getByTestId('onboarding-hero-steps')).toBeVisible();
    await expect(page.getByTestId('onboarding-hero-form')).toHaveCount(0);
    await page.getByTestId('onboarding-hero').getByRole('button', { name: 'Começar' }).click();
    await expect(page.getByTestId('onboarding-hero')).toHaveAttribute('data-status', 'started');
    await expect(page.getByTestId('onboarding-hero-form')).toBeVisible();
    await expect(page.getByTestId('onboarding-progress')).toHaveAttribute('data-status', 'in-progress');
    await expect(page.getByTestId('onboarding-progress-steps').locator('[aria-current="step"]')).toHaveCount(1);
  });

  test('keeps the configured form behind its toggle', async ({ page }) => {
    await open(page, 'section-section-onboarding');
    const configured = page.getByTestId('onboarding-configured');
    await expect(configured).toHaveAttribute('data-status', 'configured');
    await expect(configured.getByRole('heading', { level: 3, name: 'Conta de pagamento conectada' })).toBeVisible();
    const toggle = page.getByTestId('onboarding-configured-edit-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('onboarding-configured-save')).toHaveCount(0);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('onboarding-configured-save')).toBeVisible();
    await page.getByTestId('section-section-onboarding').screenshot({ path: 'test-results/data-display-section-onboarding.png' });
    await toggle.click();
    await expect(page.getByTestId('onboarding-configured-save')).toHaveCount(0);
  });
});

test.describe('the native StepCardList', () => {
  test('is a list of cards, the current one marked and the rest dashed', async ({ page }) => {
    await open(page, 'section-step-card-list');
    const list = page.getByRole('list', { name: 'Montar pedido' });
    await expect(list.getByRole('listitem')).toHaveCount(3);
    await expect(page.getByTestId('steps-step-1')).toHaveAttribute('data-state', 'current');
    await expect(page.getByTestId('steps-step-1')).toHaveAttribute('aria-current', 'step');
    await expect(page.getByTestId('steps-step-2')).toHaveAttribute('data-state', 'todo');
    await expect(page.getByTestId('steps-step-1').getByRole('heading', { level: 2, name: 'Tamanho' })).toBeVisible();
  });

  test('moves focus to the step that arrives, and reopens a done one', async ({ page }) => {
    await open(page, 'section-step-card-list');
    await page.getByTestId('steps-continue').click();
    await expect(page.getByTestId('steps-step-1')).toHaveAttribute('data-state', 'done');
    await expect(page.getByTestId('steps-step-1-answer')).toHaveText('Grande');
    // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
    await expect(page.getByRole('heading', { name: 'Sabor' })).toBeFocused();
    await page.getByRole('button', { name: 'Alterar tamanho' }).click();
    await expect(page.getByTestId('steps-step-1')).toHaveAttribute('data-state', 'current');
    // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
    await expect(page.getByRole('heading', { name: 'Tamanho' })).toBeFocused();
  });

  test('describes the change button by the error', async ({ page }) => {
    await open(page, 'section-step-card-list');
    const button = page.getByRole('button', { name: 'Corrigir CEP' });
    const error = page.getByTestId('steps-error-cep-error');
    await expect(error).toHaveText('CEP fora da área de entrega');
    const describedBy = await button.getAttribute('aria-describedby');
    expect(describedBy).toBe(await error.getAttribute('id'));
    await page.getByTestId('section-step-card-list').screenshot({ path: 'test-results/data-display-step-card-list.png' });
  });
});
