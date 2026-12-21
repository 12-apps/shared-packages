import { expect, test, type Page } from '@playwright/test';

/**
 * `@12-apps/media-player` read off the PUBLISHED web build in a real browser.
 *
 * The fixtures are VP8 webm (the Playwright Chromium has no H.264): a 2 s 16:9
 * clip and a 2 s 9:16 clip, each with a poster. What is proved here that jsdom
 * cannot: the clip LOOPS (its clock wraps and it never ends), the whole picture
 * is drawn over a blurred poster in `contain-on-blur`, only ONE video element is
 * ever decoding, a 404 and a source that never answers each call `onFail` once
 * (the poster stays), and unmount stops the media without a failure.
 * `HARNESS_SHOTS` names a folder for the screenshots a run gate keeps.
 */
const SHOTS = process.env.HARNESS_SHOTS ?? 'test-results';
const FITS = ['contain-on-blur', 'cover'] as const;
const SHAPES = ['wide', 'tall'] as const;
const SCREENS = [
  { name: '1920x1080', width: 1920, height: 1080, slot: 'land' },
  { name: '1080x1920', width: 1080, height: 1920, slot: 'port' },
] as const;

const open = async (page: Page, query: string) => {
  await page.goto(`/#/media-player?${query}`);
  await expect(page.getByTestId('media-player-page')).toBeVisible();
};

/** Samples the clip's clock until it has wrapped (a drop), or gives up after `ms`. */
const wrapsWithin = (page: Page, ms: number) =>
  page.getByTestId('mp-video').evaluate(
    (el, limit) =>
      new Promise<{ wrapped: boolean; ended: boolean; duration: number }>((resolve) => {
        const video = el as HTMLVideoElement;
        let last = video.currentTime;
        let reachedEnd = false;
        const started = performance.now();
        const timer = setInterval(() => {
          if (video.currentTime > 1) reachedEnd = true;
          const wrapped = reachedEnd && video.currentTime < last;
          last = video.currentTime;
          if (wrapped || performance.now() - started > limit) {
            clearInterval(timer);
            resolve({ wrapped, ended: video.ended, duration: video.duration });
          }
        }, 50);
      }),
    ms,
  );

test('a 2 s clip in a longer slot loops: its clock wraps to 0 and it never ends', async ({ page }) => {
  await open(page, 'shape=wide&slot=land&fit=contain-on-blur&state=play');
  const video = page.getByTestId('mp-video');
  await expect(video).toHaveJSProperty('muted', true);
  await expect(video).toHaveJSProperty('loop', true);
  await expect(video).not.toHaveAttribute('controls', /.*/);
  const result = await wrapsWithin(page, 8000);
  expect(result.duration).toBeCloseTo(2, 0);
  expect(result.wrapped).toBe(true);
  expect(result.ended).toBe(false);
  await expect(page.getByTestId('mp-fails')).toHaveText('fails: 0');
});

for (const screen of SCREENS) {
  for (const shape of SHAPES) {
    for (const fit of FITS) {
      test(`plays ${shape} in ${fit} on ${screen.name}`, async ({ page }) => {
        await page.setViewportSize({ width: screen.width, height: screen.height });
        await open(page, `shape=${shape}&slot=${screen.slot}&fit=${fit}&state=play`);
        const video = page.getByTestId('mp-video');
        await expect.poll(() => video.evaluate((el) => (el as HTMLVideoElement).currentTime)).toBeGreaterThan(0.2);
        await expect(video).toHaveCSS('object-fit', fit === 'cover' ? 'cover' : 'contain');
        // One decoding element, always: the blurred copy is an image.
        await expect(page.locator('[data-testid="mp"] video')).toHaveCount(1);
        await expect(page.locator('[data-media-blur]')).toHaveCount(fit === 'contain-on-blur' ? 1 : 0);
        // The picture fills the slot's box.
        const host = await page.getByTestId('mp-slot-host').boundingBox();
        const shown = await video.boundingBox();
        expect(shown?.width).toBeCloseTo(host?.width ?? 0, 0);
        expect(shown?.height).toBeCloseTo(host?.height ?? 0, 0);
        await page.screenshot({ path: `${SHOTS}/media-player-${shape}-${fit}-${screen.name}.png` });
      });
    }
  }
}

for (const screen of SCREENS) {
  test(`a missing clip fires onFail once and leaves the poster, on ${screen.name}`, async ({ page }) => {
    await page.setViewportSize({ width: screen.width, height: screen.height });
    await open(page, `shape=wide&slot=${screen.slot}&fit=contain-on-blur&state=fail`);
    await expect(page.getByTestId('mp-reason')).toHaveText('reason: error');
    await expect(page.getByTestId('mp')).toHaveAttribute('data-media-failed', 'true');
    await expect(page.getByTestId('mp-video')).not.toHaveAttribute('src', /.*/);
    await expect(page.getByTestId('mp-video')).toHaveAttribute('poster', /wide-poster/);
    await page.waitForTimeout(3000);
    await expect(page.getByTestId('mp-fails')).toHaveText('fails: 1');
    await page.screenshot({ path: `${SHOTS}/media-player-failed-${screen.name}.png` });
  });

  test(`a clip that never answers stalls after 2 s, once, on ${screen.name}`, async ({ page }) => {
    // Never fulfilled: the request hangs, so there is never a frame or a timeupdate.
    await page.route('**/media-player/stall.webm', () => undefined);
    await page.setViewportSize({ width: screen.width, height: screen.height });
    await open(page, `shape=tall&slot=${screen.slot}&fit=contain-on-blur&state=stall`);
    await expect(page.getByTestId('mp-fails')).toHaveText('fails: 0');
    await expect(page.getByTestId('mp-video')).toHaveAttribute('poster', /tall-poster/);
    await page.screenshot({ path: `${SHOTS}/media-player-poster-${screen.name}.png` });
    await expect(page.getByTestId('mp-reason')).toHaveText('reason: stall', { timeout: 6000 });
    await page.waitForTimeout(3000);
    await expect(page.getByTestId('mp-fails')).toHaveText('fails: 1');
    await page.screenshot({ path: `${SHOTS}/media-player-stalled-${screen.name}.png` });
  });
}

test('an image is drawn whole over a blurred copy of itself', async ({ page }) => {
  await open(page, 'shape=tall&slot=land&fit=contain-on-blur&state=image');
  await expect(page.getByTestId('mp-image')).toHaveCSS('object-fit', 'contain');
  await expect(page.locator('[data-media-blur] img')).toHaveCount(1);
  await expect(page.locator('[data-testid="mp"] video')).toHaveCount(0);
});

test('unmount stops the video and clears its source without a failure', async ({ page }) => {
  await open(page, 'shape=wide&slot=land&fit=cover&state=play');
  const video = page.getByTestId('mp-video');
  await expect.poll(() => video.evaluate((el) => (el as HTMLVideoElement).currentTime)).toBeGreaterThan(0.2);
  const handle = await video.elementHandle();
  await page.getByTestId('mp-toggle').click();
  await expect(page.getByTestId('mp')).toHaveCount(0);
  const released = await handle?.evaluate((el) => {
    const element = el as HTMLVideoElement;
    return { paused: element.paused, hasSrc: element.hasAttribute('src') };
  });
  expect(released).toEqual({ paused: true, hasSrc: false });
  await expect(page.getByTestId('mp-fails')).toHaveText('fails: 0');
});
