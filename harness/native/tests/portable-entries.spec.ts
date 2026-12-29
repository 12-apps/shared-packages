import { expect, test } from '@playwright/test';

/**
 * FUT-6996's portable non-UI entries, as Metro resolved them from the
 * PUBLISHED tarballs under the `react-native` condition: the label composer
 * names a role and falls back to the raw name, `reportError` reaches the
 * reporter the host bound (with `ApiError` from `@12-apps/app-shell/api`), and
 * `openPlanCompare` reaches the prompt host subscribed to the upsell channel,
 * and the `@12-apps/app-shell` root's `loadRouteChunk` settles with its loader;
 * `@12-apps/ui/utils` reveals a block 112 px with the 12 px gap and ships
 * `exportRows`, and `@12-apps/ui/tokens/layers` stacks 100 above the modal
 * layer (FUT-7868); `@12-apps/ui/tokens/brand-palette` solves a palette with
 * no renderer (FUT-9367), and `@12-apps/ui/tokens/color` measures black on white
 * at 21 and holds text at 4.5 by default (FUT-8227).
 */
test('the portable entries answer on the native build', async ({ page }) => {
  await page.goto('/');
  const section = page.getByTestId('section-portable-entries');
  await section.scrollIntoViewIfNeeded();
  await expect(section).toBeVisible();

  await expect(page.getByTestId('entries-chunk')).toHaveText('loaded');

  await expect(page.getByTestId('entries-reveal')).toHaveText('112 12 function');
  await expect(page.getByTestId('entries-layer')).toHaveText('100');
  await expect(page.getByTestId('entries-brand-palette')).toHaveText('#1B263B');
  await expect(page.getByTestId('entries-contrast')).toHaveText('21 4.5');

  await expect(page.getByTestId('entries-role-label')).toHaveText('Operator');
  await expect(page.getByTestId('entries-role-fallback')).toHaveText('CUSTOM');

  await expect(page.getByTestId('entries-reported')).toHaveText('none');
  await page.getByTestId('entries-report').click();
  await expect(page.getByTestId('entries-reported')).toHaveText('503 GET reports');

  await expect(page.getByTestId('entries-opened')).toHaveText('none');
  await page.getByTestId('entries-compare').click();
  await expect(page.getByTestId('entries-opened')).toHaveText('reports.export: reports.export');
});

/**
 * FUT-7231: the root of `@12-apps/observability-frontend`. A warning reaches the
 * reporter the host bound through `./report`, with the context set before the
 * binding as its tags and the buyer's e-mail redacted.
 */
test('the observability root reports on the native build', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('section-portable-entries').scrollIntoViewIfNeeded();

  await expect(page.getByTestId('entries-warned')).toHaveText('none');
  await page.getByTestId('entries-warn').click();
  await expect(page.getByTestId('entries-warned')).toHaveText(
    'not saved {"order":"o1","email":"[redacted]","tags":{"tenant":"harness"},"level":"warning"}',
  );
  await expect(page.getByTestId('entries-reported')).toHaveText('none');
});

/**
 * FUT-7155: the two native-safe entries of `@12-apps/payments-frontend`. The
 * copy pack speaks, and the return question answers "no" with nothing parked and
 * "yes" once the host hands in the link. The store the host reads is the one the
 * rule reads, which in this page is `sessionStorage`.
 */
test('the payments entries answer on the native build', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('section-portable-entries').scrollIntoViewIfNeeded();

  await expect(page.getByTestId('entries-payments-copy')).toHaveText('Paying as Ana · CNPJ ✓');
  await expect(page.getByTestId('entries-payments-return')).toHaveText('payments.checkout.hostedOrder false');
  await expect(page.getByTestId('entries-payments-parked')).toHaveText('nothing parked');

  await page.getByTestId('entries-payments-open-link').click();
  await expect(page.getByTestId('entries-payments-return')).toHaveText('payments.checkout.hostedOrder true');

  await page.evaluate(() => window.sessionStorage.setItem('payments.checkout.hostedOrder', 'kept'));
  await page.reload();
  await expect(page.getByTestId('entries-payments-parked')).toHaveText('kept');
});
