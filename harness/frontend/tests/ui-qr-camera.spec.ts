import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';
import qrcode from 'qrcode-generator';

/**
 * FUT-6993's QrCamera, read off the PUBLISHED web build in a real browser.
 *
 * Chromium's fake camera plays a still frame that holds a QR, written below as
 * a Y4M file before the browser starts. So the whole web path runs: the
 * secure-context check, `getUserMedia`, the frame grab and the decoder the
 * browser ends up with (Linux Chromium has no `BarcodeDetector`, so the lazily
 * imported jsQR chunk). The QR pane must go live and read the payload, and
 * Stop must end every track. Without the camera permission the same pane
 * reports `denied`. `HARNESS_SHOTS` names a folder for the screenshots a run
 * gate keeps; unset, they go to `test-results/`.
 */
const SHOTS = process.env.HARNESS_SHOTS ?? 'test-results';
const PAYLOAD = 'harness-qr-camera-payload';
const FRAME = { width: 640, height: 480, module: 10 };

/** One 4:2:0 frame: the QR black on white, centred, with its quiet zone. */
function writeFakeCamera(): string {
  const qr = qrcode(0, 'M');
  qr.addData(PAYLOAD);
  qr.make();
  const count = qr.getModuleCount();
  const side = count * FRAME.module;
  const left = Math.floor((FRAME.width - side) / 2);
  const top = Math.floor((FRAME.height - side) / 2);
  const luma = Buffer.alloc(FRAME.width * FRAME.height, 235);
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (!qr.isDark(row, col)) continue;
      for (let y = 0; y < FRAME.module; y += 1) {
        const start = (top + row * FRAME.module + y) * FRAME.width + left + col * FRAME.module;
        luma.fill(16, start, start + FRAME.module);
      }
    }
  }
  const chroma = Buffer.alloc((FRAME.width / 2) * (FRAME.height / 2) * 2, 128);
  const header = Buffer.from(`YUV4MPEG2 W${FRAME.width} H${FRAME.height} F30:1 Ip A1:1 C420jpeg\nFRAME\n`);
  // Outside `test-results/`: Playwright empties that folder after the spec
  // loads and before the browser starts, and Chromium would find no camera.
  // The file IS the camera Chromium is launched with, so it must be a real
  // file on disk: a mocked fs would hand the browser nothing to read.
  const dir = join(tmpdir(), 'harness-fake-camera');
  /* eslint-disable test-flakiness/no-unmocked-fs -- the fake camera Chromium reads is a real file, written once per spec load */
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'fake-camera-qr.y4m');
  writeFileSync(file, Buffer.concat([header, luma, chroma]));
  /* eslint-enable test-flakiness/no-unmocked-fs */
  return file;
}

// The full Chromium in its new headless mode: the old headless shell has no
// `getUserMedia` at all (NotSupportedError), so no camera, fake or real.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
test.use({
  channel: 'chromium',
  launchOptions: {
    ...(executablePath ? { executablePath } : {}),
    args: ['--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${writeFakeCamera()}`],
  },
});

const rect = (page: Page, id: string) =>
  page.getByTestId(id).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, left: r.left, width: r.width, height: r.height };
  });

/** Every track of the preview's stream has ended (or there is no stream). */
const lensOff = (page: Page) =>
  page.getByTestId('qr-live-video').evaluate((el) => {
    const stream = (el as HTMLVideoElement).srcObject as MediaStream | null;
    return stream === null || stream.getTracks().every((track) => track.readyState === 'ended');
  });

test.describe('with the camera granted', () => {
  test.use({ permissions: ['camera'] });

  for (const mode of ['light', 'dark'] as const) {
    for (const width of [320, 390, 1280, 1920] as const) {
      test(`reads a QR at ${width}, ${mode}, and turns the lens off`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(mode === 'dark' ? '/#/ui-qr-camera?mode=dark' : '/#/ui-qr-camera');
        const section = page.getByTestId('ui-qr-camera-page');
        await expect(section).toBeVisible();

        await expect(page.getByTestId('qr-state')).toHaveText('live: yes');
        await expect(page.getByTestId('qr-read')).toHaveText(`read: ${PAYLOAD}`);
        await expect(page.getByTestId('qr-fault')).toHaveText('fault: none');

        // The preview covers its pane; the QR frame is square, 64% of the
        // pane's width up to 260px, centred, filled once a code was found.
        await expect(page.getByTestId('qr-live-video')).toHaveCSS('object-fit', 'cover');
        const pane = await rect(page, 'qr-live');
        const frame = await rect(page, 'qr-live-reticle');
        expect(frame.width).toBeCloseTo(Math.min(pane.width * 0.64, 260), 0);
        expect(frame.height).toBeCloseTo(frame.width, 0);
        expect(frame.left - pane.left).toBeCloseTo((pane.width - frame.width) / 2, 0);
        expect(frame.top - pane.top).toBeCloseTo((pane.height - frame.height) / 2, 0);
        await expect(page.getByTestId('qr-live-reticle')).toHaveAttribute('data-solid', '');

        // The 1D pane: a 5:2 band, 88% of its width up to 400px.
        const barPane = await rect(page, 'qr-bar');
        const band = await rect(page, 'qr-bar-reticle');
        expect(band.width).toBeCloseTo(Math.min(barPane.width * 0.88, 400), 0);
        expect(band.width / band.height).toBeCloseTo(2.5, 1);

        await page.screenshot({ path: `${SHOTS}/web-qr-camera-${width}-${mode}.png`, fullPage: true });

        // Stop: every track ends, and the pane says it is no longer live.
        expect(await lensOff(page)).toBe(false);
        await page.getByTestId('qr-toggle').click();
        await expect(page.getByTestId('qr-state')).toHaveText('live: no');
        await expect.poll(() => lensOff(page)).toBe(true);
      });
    }
  }
});

test.describe('without the camera permission', () => {
  for (const mode of ['light', 'dark'] as const) {
    for (const width of [320, 390, 1280, 1920] as const) {
      test(`reports denied at ${width}, ${mode}, and again on a retry`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(mode === 'dark' ? '/#/ui-qr-camera?mode=dark' : '/#/ui-qr-camera');
        await expect(page.getByTestId('qr-fault')).toHaveText('fault: denied');
        await expect(page.getByTestId('qr-faults')).toHaveText('faults reported: 1');
        await expect(page.getByTestId('qr-state')).toHaveText('live: no');
        await expect(page.getByTestId('qr-fault-notice')).toBeVisible();
        await expect(page.getByTestId('qr-live-reticle')).toHaveCount(0);
        await page.screenshot({ path: `${SHOTS}/web-qr-camera-denied-${width}-${mode}.png`, fullPage: true });

        // Stop: the fault is put away with the camera, and the frame is back.
        await page.getByTestId('qr-toggle').click();
        await expect(page.getByTestId('qr-fault')).toHaveText('fault: none');
        await expect(page.getByTestId('qr-live-reticle')).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/web-qr-camera-stopped-${width}-${mode}.png`, fullPage: true });

        // Start: refused again, and reported again.
        await page.getByTestId('qr-toggle').click();
        await expect(page.getByTestId('qr-faults')).toHaveText('faults reported: 2');
        await expect(page.getByTestId('qr-fault')).toHaveText('fault: denied');
        await expect(page.getByTestId('qr-fault-notice')).toBeVisible();
      });
    }
  }
});

test.describe('with no camera at all', () => {
  test.use({ permissions: ['camera'], launchOptions: { ...(executablePath ? { executablePath } : {}), args: [] } });

  test('reports missing and draws the host notice', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto('/#/ui-qr-camera');
    await expect(page.getByTestId('qr-fault')).toHaveText('fault: missing');
    await expect(page.getByTestId('qr-fault-notice')).toBeVisible();
    await expect(page.getByTestId('qr-live-reticle')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/web-qr-camera-missing-390-light.png`, fullPage: true });
  });
});
