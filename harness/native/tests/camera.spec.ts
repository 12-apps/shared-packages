import { expect, test, type Page } from '@playwright/test';

/**
 * FUT-6993's QrCamera, read off the react-native-web render of the PUBLISHED
 * native build: `expo-camera` under the aim frame and the veil. The container
 * has no camera and grants no permission, so the active pane must report the
 * refusal as `denied` and keep its overlay, then report it again on a retry;
 * the inactive panes show the look.
 * `HARNESS_SHOTS` names a folder for the screenshots a run gate keeps.
 */
const SHOTS = process.env.HARNESS_SHOTS ?? 'test-results';

const rect = (page: Page, id: string) =>
  page.getByTestId(id).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, left: r.left, width: r.width, height: r.height };
  });

for (const mode of ['light', 'dark'] as const) {
  for (const width of [320, 390, 1280, 1920] as const) {
    test(`QrCamera at ${width}, ${mode}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(mode === 'dark' ? '/?view=camera&mode=dark' : '/?view=camera');
      await expect(page.getByTestId('section-qr-camera')).toBeVisible();

      // A QR frame: square, 64% of the pane's width up to 260px, centred.
      const qrPane = await rect(page, 'qr-camera-qr');
      await expect.poll(async () => (await rect(page, 'qr-camera-qr-reticle')).width).toBeCloseTo(
        Math.min(qrPane.width * 0.64, 260),
        0,
      );
      const qr = await rect(page, 'qr-camera-qr-reticle');
      expect(qr.height).toBeCloseTo(qr.width, 0);
      expect(qr.left - qrPane.left).toBeCloseTo((qrPane.width - qr.width) / 2, 0);
      expect(qr.top - qrPane.top).toBeCloseTo((qrPane.height - qr.height) / 2, 0);

      // A barcode frame: a 5:2 band, 88% of the pane's width up to 400px.
      const barPane = await rect(page, 'qr-camera-bar');
      await expect.poll(async () => (await rect(page, 'qr-camera-bar-reticle')).width).toBeCloseTo(
        Math.min(barPane.width * 0.88, 400),
        0,
      );
      const bar = await rect(page, 'qr-camera-bar-reticle');
      expect(bar.width / bar.height).toBeCloseTo(2.5, 1);

      // No camera permission here: the active pane reports `denied`, drops its
      // frame, keeps its overlay, and never read anything.
      await expect(page.getByTestId('qr-camera-fault')).toHaveText('fault: denied');
      await expect(page.getByTestId('qr-camera-live-reticle')).toHaveCount(0);
      await expect(page.getByTestId('qr-camera-overlay')).toBeVisible();
      await expect(page.getByTestId('qr-camera-reads')).toHaveText('reads: 0');
      await expect(page.getByTestId('qr-camera-faults')).toHaveText('faults reported: 1');
      await expect(page.getByTestId('qr-camera-fault-notice')).toBeVisible();

      await page.screenshot({ path: `${SHOTS}/native-qr-camera-${width}-${mode}.png`, fullPage: true });

      // Stop puts the fault away with the camera and draws the frame again;
      // Start asks again, meets the refusal again and reports it again.
      await page.getByTestId('qr-camera-toggle').click();
      await expect(page.getByTestId('qr-camera-fault')).toHaveText('fault: none');
      await expect(page.getByTestId('qr-camera-live-reticle')).toHaveCount(1);
      await page.screenshot({ path: `${SHOTS}/native-qr-camera-stopped-${width}-${mode}.png`, fullPage: true });
      await page.getByTestId('qr-camera-toggle').click();
      await expect(page.getByTestId('qr-camera-faults')).toHaveText('faults reported: 2');
      await expect(page.getByTestId('qr-camera-fault')).toHaveText('fault: denied');
    });
  }
}
