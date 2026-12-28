import { expect, test, type Locator, type Page } from '@playwright/test';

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

/** A verdict that must NOT change: the text keeps its value for the whole window. */
const staysText = (target: Locator, text: string, ms = 3000) =>
  expect(async () => {
    await expect(target).not.toHaveText(text, { timeout: 250 });
  }).not.toPass({ timeout: ms, intervals: [250] });

const open = async (page: Page, query: string) => {
  await page.goto(`/#/media-player?${query}`);
  await expect(page.getByTestId('media-player-page')).toBeVisible();
};

const clock = (page: Page) =>
  page.getByTestId('mp-video').evaluate((el) => (el as HTMLVideoElement).currentTime);

/** True once the samples climbed past 1 s and then dropped back: the clip wrapped. */
const wrapped = (samples: number[]) => {
  const peak = samples.findIndex((time) => time > 1);
  return peak >= 0 && samples.slice(peak).some((time, index, rest) => index > 0 && time < (rest[index - 1] ?? 0));
};

test('a 2 s clip in a longer slot loops: its clock wraps to 0 and it never ends', async ({ page }) => {
  await open(page, 'shape=wide&slot=land&fit=contain-on-blur&state=play');
  await expect(page.getByTestId('mp-video')).toHaveJSProperty('muted', true);
  await expect(page.getByTestId('mp-video')).toHaveJSProperty('loop', true);
  await expect(page.getByTestId('mp-video')).not.toHaveAttribute('controls', /.*/);
  const samples: number[] = [];
  await expect
    .poll(async () => { samples.push(await clock(page)); return wrapped(samples); }, { timeout: 10_000, intervals: [50] })
    .toBe(true);
  await expect(page.getByTestId('mp-video')).toHaveJSProperty('ended', false);
  await expect(page.getByTestId('mp-fails')).toHaveText('fails: 0');
});

for (const screen of SCREENS) {
  for (const shape of SHAPES) {
    for (const fit of FITS) {
      test(`plays ${shape} in ${fit} on ${screen.name}`, async ({ page }) => {
        await page.setViewportSize({ width: screen.width, height: screen.height });
        await open(page, `shape=${shape}&slot=${screen.slot}&fit=${fit}&state=play`);
        await expect.poll(() => clock(page)).toBeGreaterThan(0.2);
        await expect(page.getByTestId('mp-video')).toHaveCSS('object-fit', fit === 'cover' ? 'cover' : 'contain');
        // One decoding element, always: the blurred copy is an image.
        await expect(page.locator('[data-testid="mp"] video')).toHaveCount(1);
        await expect(page.locator('[data-media-blur]')).toHaveCount(fit === 'contain-on-blur' ? 1 : 0);
        // The picture fills the slot's box.
        const host = await page.getByTestId('mp-slot-host').boundingBox();
        const shown = await page.getByTestId('mp-video').boundingBox();
        expect(shown?.width).toBeCloseTo(host?.width ?? 0, 0);
        expect(shown?.height).toBeCloseTo(host?.height ?? 0, 0);
        if (fit === 'contain-on-blur') {
          // The blurred copy is really blurred and darkened, and its scaled-up box covers the slot.
          const filter = await page.locator('[data-media-blur] img').evaluate((node) => getComputedStyle(node).filter);
          expect(filter).toMatch(/blur\(\d+px\)/);
          expect(filter).toMatch(/brightness\(0?\.\d+\)/);
          const fill = await page.locator('[data-media-blur] img').boundingBox();
          expect(fill?.width ?? 0).toBeGreaterThanOrEqual((host?.width ?? 0) - 1);
          expect(fill?.height ?? 0).toBeGreaterThanOrEqual((host?.height ?? 0) - 1);
        }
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
    // The claim is that NOTHING more arrives; only elapsed time can show an absence.
    // eslint-disable-next-line test-flakiness/no-unconditional-wait -- proving a signal never repeats needs the clock to run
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
    // The claim is that NOTHING more arrives; only elapsed time can show an absence.
    // eslint-disable-next-line test-flakiness/no-unconditional-wait -- proving a signal never repeats needs the clock to run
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
  await expect.poll(() => clock(page)).toBeGreaterThan(0.2);
  const handle = await page.getByTestId('mp-video').elementHandle();
  await page.getByTestId('mp-toggle').click();
  await expect(page.getByTestId('mp')).toHaveCount(0);
  const released = await handle?.evaluate((el) => {
    const element = el as HTMLVideoElement;
    return { paused: element.paused, hasSrc: element.hasAttribute('src') };
  });
  expect(released).toEqual({ paused: true, hasSrc: false });
  await expect(page.getByTestId('mp-fails')).toHaveText('fails: 0');
});

test('a poster that 404s never fails a good video, and leaves no blurred copy', async ({ page }) => {
  await open(page, 'shape=wide&slot=land&fit=contain-on-blur&state=play&poster=bad');
  await expect.poll(() => clock(page)).toBeGreaterThan(0.2);
  await expect(page.getByTestId('mp-fails')).toHaveText('fails: 0');
  await expect(page.getByTestId('mp-video')).toHaveAttribute('src', /wide\.webm/);
  await expect(page.locator('[data-media-blur]')).toHaveCount(0);
});

test('an image and its poster both 404: onFail once, and nothing broken is visible', async ({ page }) => {
  await open(page, 'shape=wide&slot=land&fit=contain-on-blur&state=image-fail&poster=bad');
  await expect(page.getByTestId('mp-reason')).toHaveText('reason: error');
  await expect(page.getByTestId('mp-poster')).toHaveCount(0);
  await expect(page.getByTestId('mp-image')).toHaveCSS('visibility', 'hidden');
  await expect(page.locator('[data-media-blur]')).toHaveCount(0);
  await expect(page.getByTestId('mp-fails')).toHaveText('fails: 1');
  await page.screenshot({ path: `${SHOTS}/media-player-image-and-poster-404.png` });
});

test('an image that 404s leaves its poster, visible, and the image hidden', async ({ page }) => {
  await open(page, 'shape=wide&slot=land&fit=contain-on-blur&state=image-fail&poster=ok');
  await expect(page.getByTestId('mp-reason')).toHaveText('reason: error');
  await expect(page.getByTestId('mp-poster')).toHaveCSS('visibility', 'visible');
  await expect(page.getByTestId('mp-image')).toHaveCSS('visibility', 'hidden');
});

test('an image that never answers shows its poster, then stalls once after 2 s', async ({ page }) => {
  await page.route('**/media-player/slow.png', () => undefined);
  await open(page, 'shape=wide&slot=land&fit=contain-on-blur&state=image-slow&poster=ok');
  await expect(page.getByTestId('mp-poster')).toHaveCSS('visibility', 'visible');
  await expect(page.getByTestId('mp-fails')).toHaveText('fails: 0');
  await page.screenshot({ path: `${SHOTS}/media-player-image-loading-poster.png` });
  await expect(page.getByTestId('mp-reason')).toHaveText('reason: stall', { timeout: 6000 });
  await expect(page.getByTestId('mp-poster')).toHaveCSS('visibility', 'visible');
  await expect(page.getByTestId('mp-fails')).toHaveText('fails: 1');
});

test('a source change while mounted leaves nothing of the old slide', async ({ page }) => {
  await open(page, 'shape=wide&slot=land&fit=contain-on-blur&state=play&poster=ok');
  await expect.poll(() => clock(page)).toBeGreaterThan(0.2);
  const oldVideo = await page.getByTestId('mp-video').elementHandle();
  await page.getByTestId('mp-change').click();
  await expect(page.getByTestId('mp-video')).toHaveAttribute('src', /tall\.webm/);
  await expect(page.getByTestId('mp-video')).toHaveAttribute('poster', /tall-poster/);
  await expect(page.locator('[data-media-blur] img')).toHaveAttribute('src', /tall-poster/);
  await expect(page.locator('[data-testid="mp"] video')).toHaveCount(1);
  expect(await oldVideo?.evaluate((el) => el.isConnected)).toBe(false);
  await expect.poll(() => clock(page)).toBeGreaterThan(0.2);
  await expect(page.getByTestId('mp-fails')).toHaveText('fails: 0');
});

test('an image change shows no old picture while the new one loads', async ({ page }) => {
  const { promise: gate, resolve: release } = Promise.withResolvers<void>();
  await page.route('**/media-player/tall-poster.png', async (route) => {
    await gate;
    await route.continue();
  });
  await open(page, 'shape=wide&slot=land&fit=contain-on-blur&state=image&poster=none');
  await expect(page.getByTestId('mp-image')).toHaveCSS('visibility', 'visible');
  await page.getByTestId('mp-change').click();
  await expect(page.getByTestId('mp-image')).toHaveAttribute('src', /tall-poster/);
  await expect(page.getByTestId('mp-image')).toHaveCSS('visibility', 'hidden');
  await expect(page.locator('[data-media-blur]')).toHaveCount(1);
  await expect(page.locator('[data-media-blur] img')).toHaveAttribute('src', /tall-poster/);
  release();
  await expect(page.getByTestId('mp-image')).toHaveCSS('visibility', 'visible');
});

/**
 * YouTube mode. The IFrame API script is answered by a stub (no run depends on
 * YouTube): its `YT.Player` replaces the element with an `<iframe>` like the real
 * one, and plays, errors, stays silent or freezes as the page's hash asks. What
 * it saw is kept on `window.__yt` so a spec can read the options the package
 * built the player with. `yt-real` is the one state that goes to YouTube itself.
 */
const API_STUB = `
(function () {
  var query = new URLSearchParams(location.hash.split('?')[1] || '');
  var state = query.get('state');
  var code = Number(query.get('code') || 0);
  var log = (window.__yt = { created: 0, options: null, muted: 0, plays: 0, seeks: 0, wraps: 0, destroyed: 0 });
  function Player(element, options) {
    var self = this;
    log.created += 1;
    log.options = options;
    var frame = document.createElement('iframe');
    frame.src = 'about:blank';
    frame.style.cssText = 'width:100%;height:100%;border:0;background:#c00';
    element.replaceWith(frame);
    this.frame = frame;
    this.time = 0;
    this.timer = 0;
    this.getIframe = function () { return frame; };
    this.getCurrentTime = function () { return self.time; };
    this.getDuration = function () { return 10; };
    this.getPlayerState = function () { return 1; };
    this.mute = function () { log.muted += 1; };
    this.seekTo = function (to) { log.seeks += 1; self.time = to; setTimeout(function () { options.events.onStateChange({ target: self, data: 1 }); }, 50); };
    this.playVideo = function () { log.plays += 1; };
    this.destroy = function () { log.destroyed += 1; clearInterval(self.timer); frame.remove(); };
    if (state === 'yt-silent') return;
    setTimeout(function () {
      options.events.onReady({ target: self });
      if (state === 'yt-error') return options.events.onError({ target: self, data: code });
      options.events.onStateChange({ target: self, data: 1 });
      if (state === 'yt-frozen') return;
      self.timer = setInterval(function () {
        self.time += 0.1;
        // The real player's loop, measured on youtube-nocookie: unstarted, buffering, the playhead back to 0, playing. Never ENDED.
        if (self.time >= 10) {
          log.wraps += 1;
          options.events.onStateChange({ target: self, data: -1 });
          options.events.onStateChange({ target: self, data: 3 });
          self.time = 0;
          setTimeout(function () { options.events.onStateChange({ target: self, data: 1 }); }, 130);
        }
      }, 100);
    }, 60);
  }
  window.YT = { Player: Player };
  if (window.onYouTubeIframeAPIReady) window.onYouTubeIframeAPIReady();
})();
`;

const stubYouTube = async (page: Page) => {
  await page.route('https://www.youtube.com/iframe_api', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: API_STUB }),
  );
  await page.route('https://i.ytimg.com/**', (route) =>
    route.fulfill({ path: 'public/media-player/wide-poster.png', contentType: 'image/png' }),
  );
};

const yt = (page: Page) =>
  page.evaluate(() => (window as unknown as { __yt: { created: number; options: { host: string; playerVars: Record<string, unknown> }; muted: number; seeks: number; wraps: number; destroyed: number } }).__yt);

test('a YouTube video plays muted, without controls, behind the poster until the first frame', async ({ page }) => {
  await stubYouTube(page);
  await open(page, 'shape=wide&slot=land&state=yt-play');
  const frame = page.getByTestId('mp-youtube');
  await expect(frame).toHaveCSS('visibility', 'visible', { timeout: 10_000 });
  await expect(page.getByTestId('mp-poster')).toHaveCSS('visibility', 'hidden');
  const seen = await yt(page);
  expect(seen.options.host).toBe('https://www.youtube-nocookie.com');
  expect(seen.options.playerVars).toMatchObject({ autoplay: 1, mute: 1, controls: 0, rel: 0, playsinline: 1, loop: 1, iv_load_policy: 3, cc_load_policy: 0 });
  expect(seen.muted).toBeGreaterThan(0);
  await expect(frame).toHaveCSS('pointer-events', 'none');
  await expect(frame.locator('iframe')).toHaveAttribute('tabindex', '-1');
  await expect(page.getByTestId('mp-fails')).toHaveText('fails: 0');
});

test('the YouTube poster is up across every loop wrap and the video is back after the title bar is gone', async ({ page }) => {
  test.setTimeout(60_000);
  await stubYouTube(page);
  await open(page, 'shape=wide&slot=land&state=yt-play');
  const frame = page.getByTestId('mp-youtube');
  const poster = page.getByTestId('mp-poster');
  await expect(frame).toHaveCSS('visibility', 'visible', { timeout: 10_000 });
  // The last second of the pass (the stub's clip is 10 s): the poster is up before the wrap, with no ENDED ever sent.
  await expect(frame).toHaveCSS('visibility', 'hidden', { timeout: 15_000 });
  await expect(poster).toHaveCSS('visibility', 'visible');
  expect((await yt(page)).wraps).toBe(0);
  await expect.poll(async () => (await yt(page)).wraps).toBe(1);
  await expect(frame).toHaveCSS('visibility', 'hidden');
  await expect(frame).toHaveCSS('visibility', 'visible', { timeout: 10_000 });
  await expect(poster).toHaveCSS('visibility', 'hidden');
  expect((await yt(page)).seeks).toBe(0);
  await expect(page.getByTestId('mp-fails')).toHaveText('fails: 0');
});

test('YouTube waits behind the poster before the first frame', async ({ page }) => {
  await stubYouTube(page);
  await open(page, 'shape=wide&slot=land&state=yt-silent');
  await expect(page.getByTestId('mp-poster')).toHaveCSS('visibility', 'visible');
  await expect(page.getByTestId('mp-youtube')).toHaveCSS('visibility', 'hidden');
});

test('a YouTube slot with no poster of its own draws the video thumbnail', async ({ page }) => {
  await stubYouTube(page);
  await open(page, 'shape=wide&slot=land&state=yt-silent&poster=none');
  await expect(page.getByTestId('mp-poster')).toHaveAttribute('src', /i\.ytimg\.com\/vi\/dQw4w9WgXcQ\//);
});

for (const [code, reason] of [[2, 'invalid'], [5, 'error'], [100, 'unavailable'], [101, 'embed-blocked'], [150, 'embed-blocked']] as const) {
  test(`YouTube error ${code} calls onFail once with ${reason} and keeps the poster`, async ({ page }) => {
    await stubYouTube(page);
    await open(page, `shape=wide&slot=land&state=yt-error&code=${code}`);
    await expect(page.getByTestId('mp-fails')).toHaveText('fails: 1');
    await expect(page.getByTestId('mp-reason')).toHaveText(`reason: ${reason}`);
    await expect(page.getByTestId('mp-poster')).toHaveCSS('visibility', 'visible');
    await expect(page.getByTestId('mp-youtube')).toHaveCSS('visibility', 'hidden');
    await expect.poll(async () => (await yt(page)).destroyed).toBeGreaterThan(0);
    await staysText(page.getByTestId('mp-fails'), 'fails: 1');
  });
}

test('YouTube with the API script blocked calls onFail("offline") once within the budget', async ({ page }) => {
  await page.route('https://www.youtube.com/iframe_api', (route) => route.abort());
  await page.route('https://i.ytimg.com/**', (route) => route.abort());
  await open(page, 'shape=wide&slot=land&state=yt-play');
  await expect(page.getByTestId('mp-reason')).toHaveText('reason: offline');
  await expect(page.getByTestId('mp-fails')).toHaveText('fails: 1');
  await expect(page.getByTestId('mp-poster')).toHaveCSS('visibility', 'visible');
});

test('YouTube recovers on the next attempt when only the second script of the API failed', async ({ page }) => {
  // YouTube's own loader: it marks YT.loading and adds the second file once, as the real iframe_api does.
  const widget = 'https://www.youtube.com/s/player/harness/www-widgetapi.js';
  const loader = `var YT = window.YT || { loading: 0 }; window.YT = YT;
    if (!YT.loading) { YT.loading = 1; var s = document.createElement('script'); s.id = 'www-widgetapi-script'; s.src = '${widget}'; document.head.appendChild(s); }`;
  await stubYouTube(page);
  await page.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({ contentType: 'text/javascript', body: loader }));
  await page.route(widget, (route) => route.fulfill({ contentType: 'text/javascript', body: API_STUB }));
  // The latest route answers first: the second file is refused once, then the one above serves it.
  await page.route(widget, (route) => route.abort(), { times: 1 });
  await open(page, 'shape=wide&slot=land&state=yt-play');
  await expect(page.getByTestId('mp-reason')).toHaveText('reason: offline');
  await page.getByTestId('mp-toggle').click();
  await page.getByTestId('mp-toggle').click();
  await expect(page.getByTestId('mp-youtube')).toHaveCSS('visibility', 'visible', { timeout: 10_000 });
  await expect(page.getByTestId('mp-fails')).toHaveText('fails: 1');
});

test('YouTube whose player never becomes ready fails as offline, and one that freezes as a stall', async ({ page }) => {
  await stubYouTube(page);
  await open(page, 'shape=wide&slot=land&state=yt-silent');
  await expect(page.getByTestId('mp-reason')).toHaveText('reason: offline');
  await open(page, 'shape=wide&slot=land&state=yt-frozen');
  await page.reload();
  await expect(page.getByTestId('mp-reason')).toHaveText('reason: stall');
  await expect(page.getByTestId('mp-fails')).toHaveText('fails: 1');
});

test('unmounting a YouTube slot destroys the player and fails nothing', async ({ page }) => {
  await stubYouTube(page);
  await open(page, 'shape=wide&slot=land&state=yt-play');
  await expect(page.getByTestId('mp-youtube')).toHaveCSS('visibility', 'visible', { timeout: 10_000 });
  await page.getByTestId('mp-toggle').click();
  await expect(page.getByTestId('mp-youtube')).toHaveCount(0);
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect.poll(async () => (await yt(page)).destroyed).toBe(1);
  await staysText(page.getByTestId('mp-fails'), 'fails: 0');
});

test('changing the YouTube video builds one new player and destroys the old', async ({ page }) => {
  await stubYouTube(page);
  await open(page, 'shape=wide&slot=land&state=yt-play');
  await expect(page.getByTestId('mp-youtube')).toHaveCSS('visibility', 'visible', { timeout: 10_000 });
  await page.getByTestId('mp-change').click();
  await expect(page.getByTestId('mp-src')).toHaveText('src: youtube:aqz-KE-bpKQ');
  await expect.poll(async () => (await yt(page)).created).toBe(2);
  expect((await yt(page)).destroyed).toBe(1);
  await expect(page.getByTestId('mp-fails')).toHaveText('fails: 0');
});

test('the YouTube frame is 16:9 inside the slot: contained keeps the box, cover overflows it', async ({ page }) => {
  await stubYouTube(page);
  for (const [fit, check] of [['contain-on-blur', 'inside'], ['cover', 'covers']] as const) {
    await open(page, `shape=wide&slot=port&fit=${fit}&state=yt-play`);
    await page.reload();
    await expect(page.getByTestId('mp-youtube')).toHaveCSS('visibility', 'visible', { timeout: 10_000 });
    const host = (await page.getByTestId('mp-slot-host').boundingBox())!;
    const box = (await page.getByTestId('mp-youtube').boundingBox())!;
    expect(Math.abs(box.width / box.height - 16 / 9)).toBeLessThan(0.03);
    if (check === 'inside') expect(box.width).toBeLessThanOrEqual(host.width + 1);
    else expect(box.height).toBeGreaterThanOrEqual(host.height - 1);
  }
});

test('YouTube reads its size again when the slot changes, with no remount', async ({ page }) => {
  await stubYouTube(page);
  await open(page, 'shape=wide&slot=land&state=yt-play');
  await expect(page.getByTestId('mp-youtube')).toHaveCSS('visibility', 'visible', { timeout: 10_000 });
  const before = (await page.getByTestId('mp-youtube').boundingBox())!;
  await page.getByTestId('mp-resize').click();
  await expect.poll(async () => (await page.getByTestId('mp-youtube').boundingBox())!.width).toBeLessThan(before.width / 2);
  expect((await yt(page)).created).toBe(1);
  await page.getByTestId('mp-resize').click();
  await expect.poll(async () => (await page.getByTestId('mp-youtube').boundingBox())!.width).toBeGreaterThan(before.width - 2);
});

const WIDTHS = [
  { name: '390x844', width: 390, height: 844, slot: 'small' },
  { name: '1280x800', width: 1280, height: 800, slot: 'land' },
  { name: '1920x1080', width: 1920, height: 1080, slot: 'land' },
] as const;

for (const screen of WIDTHS) {
  for (const state of ['yt-play', 'yt-silent', 'yt-error'] as const) {
    test(`YouTube ${state} on ${screen.name} (shot)`, async ({ page }) => {
      await stubYouTube(page);
      await page.setViewportSize({ width: screen.width, height: screen.height });
      await open(page, `shape=wide&slot=${screen.slot}&state=${state}&code=150`);
      if (state === 'yt-play') await expect(page.getByTestId('mp-youtube')).toHaveCSS('visibility', 'visible', { timeout: 10_000 });
      if (state === 'yt-error') await expect(page.getByTestId('mp-fails')).toHaveText('fails: 1');
      await page.screenshot({ path: `${SHOTS}/youtube-stub-${state}-${screen.name}.png` });
    });
  }
}

// Goes to YouTube itself: only with HARNESS_YT_REAL=1, for the run gate.
const REAL_YOUTUBE = process.env.HARNESS_YT_REAL === '1';
for (const screen of REAL_YOUTUBE ? WIDTHS : []) {
  test(`a real public YouTube video on ${screen.name} (run gate only)`, async ({ page }) => {
    await page.setViewportSize({ width: screen.width, height: screen.height });
    await open(page, `shape=wide&slot=${screen.slot}&state=yt-real&id=${process.env.HARNESS_YT_ID ?? 'aqz-KE-bpKQ'}`);
    const frame = page.getByTestId('mp-youtube');
    await expect(frame).toHaveCSS('visibility', 'visible', { timeout: 30_000 });
    await expect(frame.locator('iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/.*mute=1/);
    await page.screenshot({ path: `${SHOTS}/youtube-real-${screen.name}-a.png` });
    await staysText(page.getByTestId('mp-fails'), 'fails: 0', 4000);
    await page.screenshot({ path: `${SHOTS}/youtube-real-${screen.name}-b.png` });
    await expect(page.getByTestId('mp-fails')).toHaveText('fails: 0');
  });
}
