import { expect, test } from '@playwright/test';

/**
 * The native `PasswordStrength` from the PUBLISHED tarball: the meter follows
 * what is typed in its three shapes, ticks each requirement off, and writes the
 * password nowhere.
 */
for (const mode of ['light', 'dark'] as const) {
  test(`follows a password as it is typed (${mode})`, async ({ page }) => {
    await page.goto(mode === 'dark' ? '/?mode=dark' : '/');
    const section = page.getByTestId('section-password-strength');
    const field = page.getByTestId('password-strength-field');
    const meters = section.getByRole('progressbar');
    const list = page.getByTestId('password-strength-linear');

    await expect(meters).toHaveCount(3);
    await expect(list.getByTestId('close-icon')).toHaveCount(5);
    await expect(section.getByTestId('strength-arc')).toHaveCount(0);

    await field.fill('Senha');
    await expect(list.getByTestId('check-icon')).toHaveCount(2);
    for (const meter of await meters.all()) await expect(meter).toHaveAttribute('aria-valuetext', 'Fraca');
    await expect(section.getByTestId('strength-arc').locator('circle')).toBeVisible();
    await section.screenshot({ path: `test-results/password-strength-weak-${mode}.png` });

    await field.fill('Abcdef1!');
    await expect(list.getByTestId('check-icon')).toHaveCount(5);
    for (const meter of await meters.all()) await expect(meter).toHaveAttribute('aria-valuetext', 'Forte');
    for (const shape of ['linear', 'steps', 'circular']) {
      expect(await page.getByTestId(`password-strength-${shape}`).evaluate((box) => box.outerHTML)).not.toContain('Abcdef1!');
    }
    await section.screenshot({ path: `test-results/password-strength-strong-${mode}.png` });
  });
}
