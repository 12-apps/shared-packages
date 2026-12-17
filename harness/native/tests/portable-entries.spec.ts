import { expect, test } from '@playwright/test';

/**
 * FUT-6996's portable non-UI entries, as Metro resolved them from the
 * PUBLISHED tarballs under the `react-native` condition: the label composer
 * names a role and falls back to the raw name, `reportError` reaches the
 * reporter the host bound (with `ApiError` from `@12-apps/app-shell/api`), and
 * `openPlanCompare` reaches the prompt host subscribed to the upsell channel,
 * and the `@12-apps/app-shell` root's `loadRouteChunk` settles with its loader.
 */
test('the portable entries answer on the native build', async ({ page }) => {
  await page.goto('/');
  const section = page.getByTestId('section-portable-entries');
  await section.scrollIntoViewIfNeeded();
  await expect(section).toBeVisible();

  await expect(page.getByTestId('entries-chunk')).toHaveText('loaded');

  await expect(page.getByTestId('entries-role-label')).toHaveText('Operator');
  await expect(page.getByTestId('entries-role-fallback')).toHaveText('CUSTOM');

  await expect(page.getByTestId('entries-reported')).toHaveText('none');
  await page.getByTestId('entries-report').click();
  await expect(page.getByTestId('entries-reported')).toHaveText('503 GET reports');

  await expect(page.getByTestId('entries-opened')).toHaveText('none');
  await page.getByTestId('entries-compare').click();
  await expect(page.getByTestId('entries-opened')).toHaveText('reports.export: reports.export');
});
