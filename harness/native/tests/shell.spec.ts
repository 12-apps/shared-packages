import { expect, test } from '@playwright/test';

/**
 * FUT-7307 on the native build, at the widths of a phone: the shell asks for
 * consent over the app, opens each document outside it, and lets the person in
 * once they accept; a screen from an older build says so and starts over; the
 * nav is as it was left.
 */
for (const width of [320, 390] as const) {
  for (const mode of ['light', 'dark'] as const) {
    test(`the shell asks, reports and remembers at ${width} (${mode})`, async ({ page, context }) => {
      await context.route('https://loja.example/**', (route) => route.fulfill({ body: 'documento' }));
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`/?view=shell${mode === 'dark' ? '&mode=dark' : ''}`);
      const accept = page.getByTestId('terms-consent-accept');
      await expect(accept).toBeVisible();
      await expect(page.getByTestId('shell-who')).toHaveText('Ana');
      await page.screenshot({ path: `test-results/shell-consent-${width}-${mode}.png` });

      for (const [name, address] of [
        ['Ler as condições de uso', 'https://loja.example/condicoes'],
        ['Ler a política de privacidade', 'https://loja.example/privacidade'],
      ] as const) {
        const opened = context.waitForEvent('page');
        await page.getByText(name, { exact: true }).click();
        const document = await opened;
        await expect(document).toHaveURL(address);
        await document.close();
      }

      await accept.click();
      await expect(accept).toHaveCount(0);

      await page.getByTestId('shell-break').click();
      await expect(page.getByTestId('route-error')).toContainText('Há uma versão nova');
      await page.screenshot({ path: `test-results/shell-old-screen-${width}-${mode}.png` });
      await page.getByRole('button', { name: 'Carregar a versão nova' }).click();
      await expect(page.getByTestId('route-error')).toHaveCount(0);
      await expect(page.getByTestId('shell-break')).toBeVisible();
      await page.getByTestId('shell-reports').click();
      await expect(page.getByTestId('shell-reports')).toHaveText('Falhas avisadas: 1');

      await page.getByTestId('shell-rail').click();
      await expect(page.getByTestId('shell-rail')).toHaveText('Menu recolhido');
      await page.getByTestId('shell-nav').click();
      await expect(page.getByTestId('shell-rail')).toHaveCount(0);
      await page.getByTestId('shell-nav').click();
      await expect(page.getByTestId('shell-rail')).toHaveText('Menu recolhido');
    });
  }
}
