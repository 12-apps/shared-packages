import { expect, test } from '@playwright/test';

/**
 * FUT-6993's QrCamera with NO camera at all, in its own file: the browser is
 * launched without the fake device, and `launchOptions` can only be set at a
 * file's top level (a describe group's `test.use` would force a new worker).
 * The camera permission is granted, so `getUserMedia` meets no device and the
 * pane reports `missing`; the host draws its notice and the frame is dropped.
 */
const SHOTS = process.env.HARNESS_SHOTS ?? 'test-results';

// The full Chromium (new headless): the old headless shell has no
// `getUserMedia` at all, which would read as `unsupported`, not `missing`.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
test.use({
  channel: 'chromium',
  permissions: ['camera'],
  launchOptions: { ...(executablePath ? { executablePath } : {}), args: [] },
});

test('reports missing and draws the host notice', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/#/ui-qr-camera');
  await expect(page.getByTestId('qr-fault')).toHaveText('fault: missing');
  await expect(page.getByTestId('qr-fault-notice')).toBeVisible();
  await expect(page.getByTestId('qr-live-reticle')).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/web-qr-camera-missing-390-light.png`, fullPage: true });
});
