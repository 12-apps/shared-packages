/* eslint-disable test-flakiness/no-global-state-mutation, test-flakiness/no-unmocked-fs --
   The counters are closures a route handler updates in its own test, and the 60 MB case needs a
   sparse file on disk (Playwright refuses a buffer over 50 MB) written under the test's outputPath. */
import { appendFileSync, mkdirSync, truncateSync, writeFileSync } from 'node:fs';

import { expect, test, type Page, type Route } from '@playwright/test';

/**
 * `@12-apps/video-upload/react` read off the PUBLISHED web build in a real browser.
 *
 * The API is stubbed with `page.route`: what is proved here that jsdom cannot is the
 * real `XMLHttpRequest` (its upload and its refusals), the real `File` reading, the
 * tile at a phone and a desktop width, and that a refused file never leaves the tab.
 * `HARNESS_SHOTS` names a folder for the screenshots a run gate keeps.
 */
const SHOTS = process.env.HARNESS_SHOTS ?? 'test-results';
const SCREENS = [
  { name: '390', width: 390, height: 844 },
  { name: '1280', width: 1280, height: 800 },
  { name: '1920', width: 1920, height: 1080 },
] as const;

/** The first bytes of a camera MP4: an `ftyp` box, brand `isom`. The server sniffs these, never the name. */
function mp4(extraBytes = 64): Buffer {
  const brand = Buffer.from('isom', 'latin1');
  const head = Buffer.alloc(24);
  head.writeUInt32BE(24, 0);
  head.write('ftyp', 4, 'latin1');
  brand.copy(head, 8);
  head.write('isom', 16, 'latin1');
  head.write('avc1', 20, 'latin1');
  return Buffer.concat([head, Buffer.alloc(extraBytes)]);
}

const keyOf = (route: Route): string => {
  const match = /\/uploads\/video\/([^/]+)\/status/.exec(route.request().url());
  return decodeURIComponent(match?.[1] ?? '');
};

const statusAnswer = (route: Route, state: Record<string, unknown>) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { videoKey: keyOf(route), ...state } }) });

const MODES = ['light', 'dark'] as const;
type Mode = (typeof MODES)[number];

const open = async (page: Page, query = '', mode: Mode = 'light') => {
  const params = [mode === 'dark' ? 'mode=dark' : '', query].filter(Boolean).join('&');
  await page.goto(`/#/video-upload${params ? `?${params}` : ''}`);
  await expect(page.getByTestId('video-upload-page')).toBeVisible();
};

/** The upload mount's routes. The harness page makes calls of its own (`/api/observability-config`, `/api/desk-session`); the claim is that no UPLOAD request leaves the tab. */
const UPLOAD_ROUTE = '/api/uploads/video';

/**
 * Put the keyboard at a known place: the top edge of the page's own box, before the tile. A click on a
 * box with no handler moves where the next Tab starts from; it does not depend on how many controls the
 * harness shell holds ahead of the page, which is what a bare first Tab does.
 */
const startKeyboardAtThePage = async (page: Page) => {
  await page.getByTestId('video-upload-page').click({ position: { x: 1, y: 1 } });
};

const shoot = async (page: Page, name: string, mode: Mode = 'light') => {
  for (const screen of SCREENS) {
    await page.setViewportSize({ width: screen.width, height: screen.height });
    await page.screenshot({ path: `${SHOTS}/video-upload/${mode}-${name}-${screen.width}x${screen.height}.png` });
  }
};


/**
 * Every word inside the tile, its computed colour (with its own and its parents' opacity) over
 * the nearest painted ground, as a WCAG ratio. Written to `contrast.txt` beside the shots.
 */
const CONTRAST_MIN = 4.5;
const inkOn = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((root) => {
    const parse = (value: string): number[] => (/rgba?\(([^)]+)\)/.exec(value)?.[1] ?? '0,0,0,0').split(/[ ,/]+/).filter(Boolean).map(Number);
    const lum = ([r = 0, g = 0, b = 0]: number[]) => {
      const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const poster = root.querySelector('img');
    const ground = (node: Element): { rgb: number[]; hidden: boolean } => {
      const layers: number[][] = [];
      let hidden = true;
      for (let at: Element | null = node; at; at = at.parentElement) {
        const layer = parse(getComputedStyle(at).backgroundColor);
        if ((layer[3] ?? 1) > 0) layers.unshift(layer);
        if ((layer[3] ?? 1) === 1) {
          // an opaque ground that holds the poster is painted over by it: the word sits on the picture
          hidden = poster !== null && at.contains(poster);
          break;
        }
      }
      const rgb = layers.reduce<number[]>(
        (under, [r = 0, g = 0, b = 0, a = 1]) => [r, g, b].map((c, i) => c * a + (under[i] ?? 255) * (1 - a)),
        [255, 255, 255],
      );
      return { rgb, hidden: hidden && poster !== null };
    };
    const out: { text: string; ratio: number; overPoster: boolean }[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? '').trim();
      const el = n.parentElement;
      if (!text || !el) continue;
      let opacity = 1;
      for (let at: Element | null = el; at; at = at.parentElement) opacity *= Number(getComputedStyle(at).opacity);
      const [r = 0, g = 0, b = 0, a = 1] = parse(getComputedStyle(el).color);
      const { rgb: bg, hidden } = ground(el);
      const k = a * opacity;
      const mixed = [r, g, b].map((c, i) => c * k + (bg[i] ?? 255) * (1 - k));
      const [hi, lo] = [lum(mixed), lum(bg)].sort((x, y) => y - x);
      out.push({ text, ratio: Math.round((((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05)) * 100) / 100, overPoster: hidden });
    }
    return out;
  });

const checkInk = async (page: Page, testId: string, state: string, mode: Mode) => {
  mkdirSync(`${SHOTS}/video-upload`, { recursive: true });
  const words = await inkOn(page, testId);
  expect(words.length).toBeGreaterThan(0);
  for (const word of words) {
    appendFileSync(`${SHOTS}/video-upload/contrast.txt`, `${mode} ${state} "${word.text}" ${word.ratio}${word.overPoster ? ' OVER THE POSTER' : ''}\n`);
    expect(word.overPoster, `${mode} ${state} "${word.text}" shows the poster through`).toBe(false);
    expect(word.ratio, `${mode} ${state} "${word.text}"`).toBeGreaterThanOrEqual(CONTRAST_MIN);
  }
};

const tileSize = async (page: Page) => (await page.getByTestId('vu-tile').boundingBox()) ?? { width: 0, height: 0 };

for (const mode of MODES) {
  test(`the empty tile is 96x72 and offers the file picker (${mode})`, async ({ page }) => {
    await open(page, '', mode);
    await expect(page.getByTestId('vu-phase')).toHaveText('phase: empty');
    const box = await tileSize(page);
    expect([box.width, box.height]).toEqual([96, 72]);
    await expect(page.locator('input[type="file"]')).toHaveAttribute('accept', /video\/mp4/);
    await checkInk(page, 'vu-tile', 'empty', mode);
    await shoot(page, 'empty', mode);
  });
}
for (const mode of MODES) {
  test(`a video that is still converting is followed again when the screen reopens (${mode})`, async ({ page }) => {
    let asked = 0;
    await page.route('**/api/uploads/video/*/status', (route) => {
      asked += 1;
      return asked < 2 ? statusAnswer(route, { status: 'processing' }) : statusAnswer(route, { status: 'ready', durationSeconds: 20, width: 720, height: 1280 });
    });
    await open(page, 'state=converting', mode);
    await expect(page.getByTestId('vu-tile-converting')).toBeVisible();
    const box = await tileSize(page);
    expect([box.width, box.height]).toEqual([96, 72]);
    await checkInk(page, 'vu-tile', 'converting', mode);
    await shoot(page, 'converting', mode);
    await expect(page.getByTestId('vu-phase')).toHaveText('phase: ready', { timeout: 15_000 });
    await expect(page.getByTestId('vu-saved')).toHaveText('saved: ready');
  });
}
for (const mode of MODES) {
  test(`a ready video shows its poster and length, with the remove below the row (${mode})`, async ({ page }) => {
    await page.route('**/api/uploads/video/*/status', (route) => statusAnswer(route, { status: 'ready', durationSeconds: 20, width: 720, height: 1280 }));
    await open(page, 'state=ready', mode);
    await expect(page.getByTestId('vu-tile-ready')).toBeVisible();
    await expect(page.getByTestId('vu-tile')).toContainText('0:20');
    await expect(page.getByTestId('vu-tile-poster')).toBeVisible();
    // Nothing sits on the picture but its marks: the chip is whole inside the tile, and the
    // remove is a labelled button of a finger's size BELOW the row.
    const tile = (await page.getByTestId('vu-tile').boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
    const chip = (await page.getByText('Só na TV').boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
    expect(chip.x).toBeGreaterThanOrEqual(tile.x);
    expect(chip.x + chip.width).toBeLessThanOrEqual(tile.x + tile.width);
    expect(await page.getByText('Só na TV').evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    await expect(page.getByTestId('vu-tile').getByRole('button')).toHaveCount(0);
    const remove = page.getByRole('button', { name: 'Remover vídeo' });
    const target = (await remove.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
    expect(target.height).toBeGreaterThanOrEqual(44);
    expect(target.y).toBeGreaterThanOrEqual(tile.y + tile.height);
    await checkInk(page, 'vu-tile', 'ready', mode);
    await shoot(page, 'ready', mode);
    if (mode === 'light') {
      await remove.click();
      await expect(page.getByTestId('vu-phase')).toHaveText('phase: empty');
      await expect(page.getByTestId('vu-saved')).toHaveText('saved: none');
      // eslint-disable-next-line test-flakiness/no-focus-check -- the web-first assertion retries; the rule does not tell it from a one-shot read
      await expect(page.getByTestId('vu-tile')).toBeFocused();
    }
  });
}
for (const mode of MODES) {
  test(`a poster that does not load leaves the neutral ground, never a broken image (${mode})`, async ({ page }) => {
    await page.route('**/video-upload/poster.png', (route) => route.fulfill({ status: 404 }));
    await page.route('**/api/uploads/video/*/status', (route) => statusAnswer(route, { status: 'ready', durationSeconds: 20, width: 720, height: 1280 }));
    await open(page, 'state=ready', mode);
    await expect(page.getByTestId('vu-tile-ready')).toBeVisible();
    await expect(page.getByTestId('vu-tile-poster')).toHaveCount(0);
    await expect(page.getByTestId('vu-tile')).toContainText('0:20');
    await checkInk(page, 'vu-tile', 'ready-no-poster', mode);
    await shoot(page, 'ready-no-poster', mode);
  });
}
for (const mode of MODES) {
  test(`a failed status says its own reason, and a cause says it more exactly (${mode})`, async ({ page }) => {
    await page.route('**/api/uploads/video/*/status', (route) =>
      statusAnswer(route, { status: 'failed', reason: 'conversion_failed', cause: 'resolution_too_high' }),
    );
    await open(page, 'state=converting', mode);
    await expect(page.getByTestId('vu-tile-press')).toBeVisible({ timeout: 15_000 });
    const message = page.getByTestId('video-upload-actions-message');
    await expect(message).toBeVisible();
    await expect(message).toContainText(/resolu/i);
    const box = await tileSize(page);
    expect([box.width, box.height]).toEqual([96, 72]);
    await checkInk(page, 'vu-tile', 'failed', mode);
    await shoot(page, 'failed', mode);
  });
}
for (const mode of MODES) {
  test(`a 60 MB file is refused before any request leaves the tab (${mode})`, async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes(UPLOAD_ROUTE)) requests.push(request.url());
    });
    await open(page, '', mode);
    // Playwright refuses a buffer over 50 MB, so the file is a sparse one on disk: a real
    // 60 MB `File` whose first bytes are an MP4's, without allocating them.
    const big = test.info().outputPath('grande.mp4');
    writeFileSync(big, mp4());
    truncateSync(big, 60 * 1024 * 1024);
    await page.locator('input[type="file"]').setInputFiles(big);
    const message = page.getByTestId('video-upload-actions-message');
    await expect(message).toContainText('50');
    expect(requests).toEqual([]);
    await expect(page.getByTestId('vu-phase')).toHaveText('phase: failed');
    await checkInk(page, 'vu-tile', 'refused-too-large', mode);
    await shoot(page, 'refused-too-large', mode);
  });
}
test('a file that is not a video is refused by its bytes, whatever its name says', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes(UPLOAD_ROUTE)) requests.push(request.url());
  });
  await open(page);
  await page.locator('input[type="file"]').setInputFiles({ name: 'filme.mp4', mimeType: 'video/mp4', buffer: Buffer.from('apenas texto, nada de video') });
  await expect(page.getByTestId('video-upload-actions-message')).toBeVisible();
  expect(requests).toEqual([]);
});
for (const mode of MODES) {
  test(`a pick goes up, is followed through its conversion and ends ready (${mode})`, async ({ page }) => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let posted = 0;
    await page.route('**/api/uploads/video', async (route) => {
      posted += 1;
      await held;
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ data: { videoKey: 'videos/store/11111111-1111-4111-8111-111111111111/video.mp4', status: 'processing' } }),
      });
    });
    let asked = 0;
    await page.route('**/api/uploads/video/*/status', (route) => {
      asked += 1;
      return asked < 2 ? statusAnswer(route, { status: 'processing' }) : statusAnswer(route, { status: 'ready', durationSeconds: 20, width: 720, height: 1280 });
    });
    await open(page, '', mode);
    await page.locator('input[type="file"]').setInputFiles({ name: 'cardapio.mp4', mimeType: '', buffer: mp4(4096) });
    await expect(page.getByTestId('vu-tile-sending')).toBeVisible();
    const box = await tileSize(page);
    expect([box.width, box.height]).toEqual([96, 72]);
    await checkInk(page, 'vu-tile', 'sending', mode);
    await shoot(page, 'sending', mode);
    release();
    await expect(page.getByTestId('vu-phase')).toHaveText('phase: ready', { timeout: 20_000 });
    expect(posted).toBe(1);
  });
}
for (const mode of MODES) {
  test(`a connection lost during the upload shows the failure with a retry that sends again (${mode})`, async ({ page }) => {
    let posted = 0;
    await page.route('**/api/uploads/video', async (route) => {
      posted += 1;
      if (posted === 1) {
        await route.abort('connectionreset');
        return;
      }
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ data: { videoKey: 'videos/store/22222222-2222-4222-8222-222222222222/video.mp4', status: 'processing' } }),
      });
    });
    await page.route('**/api/uploads/video/*/status', (route) => statusAnswer(route, { status: 'processing' }));
    await open(page, '', mode);
    await page.locator('input[type="file"]').setInputFiles({ name: 'cardapio.mp4', mimeType: 'video/mp4', buffer: mp4(4096) });
    await expect(page.getByTestId('video-upload-actions-message')).toBeVisible();
    const box = await tileSize(page);
    expect([box.width, box.height]).toEqual([96, 72]);
    await checkInk(page, 'vu-tile', 'offline', mode);
    await shoot(page, 'offline', mode);
    await page.getByTestId('video-upload-actions-retry').click();
    await expect(page.getByTestId('vu-tile-converting')).toBeVisible();
    expect(posted).toBe(2);
  });
}
test('a host that scopes its uploads gets its query on the upload and on every status read', async ({ page }) => {
  const posted: string[] = [];
  const asked: string[] = [];
  await page.route(/\/api\/uploads\/video(\?|$)/, (route) => {
    posted.push(new URL(route.request().url()).search);
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ data: { videoKey: 'videos/store/33333333-3333-4333-8333-333333333333/video.mp4', status: 'processing' } }),
    });
  });
  await page.route(/\/api\/uploads\/video\/[^/]+\/status(\?|$)/, (route) => {
    asked.push(new URL(route.request().url()).search);
    return asked.length < 2
      ? statusAnswer(route, { status: 'processing' })
      : statusAnswer(route, { status: 'ready', durationSeconds: 20, width: 720, height: 1280 });
  });
  await open(page, 'scoped=1');
  await page.locator('input[type="file"]').setInputFiles({ name: 'cardapio.mp4', mimeType: 'video/mp4', buffer: mp4(4096) });
  await expect(page.getByTestId('vu-phase')).toHaveText('phase: ready', { timeout: 20_000 });
  const scope = '?tenant=loja%20%26%20caf%C3%A9';
  expect(posted).toEqual([scope]);
  expect(asked).toEqual([scope, scope]);
});

test('Close on a failed video the host holds clears it for the host as well', async ({ page }) => {
  await open(page, 'state=failed&reason=too_long');
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByTestId('video-upload-actions-dismiss').click();
  await expect(page.getByTestId('vu-phase')).toHaveText('phase: empty');
  await expect(page.getByTestId('vu-saved')).toHaveText('saved: none');
});

test('a video the server no longer has says so, and Close clears it for the host', async ({ page }) => {
  await page.route('**/api/uploads/video/*/status', (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }));
  await open(page, 'state=converting');
  await expect(page.getByTestId('video-upload-actions-message')).toContainText(/não existe mais/i, { timeout: 15_000 });
  await expect(page.getByTestId('video-upload-actions-retry')).toHaveCount(0);
  await page.getByTestId('video-upload-actions-dismiss').click();
  await expect(page.getByTestId('vu-saved')).toHaveText('saved: none');
});

test('a 401 during the upload says the session ended', async ({ page }) => {
  await page.route('**/api/uploads/video', (route) =>
    route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'unauthorized' }) }),
  );
  await open(page);
  await page.locator('input[type="file"]').setInputFiles({ name: 'cardapio.mp4', mimeType: 'video/mp4', buffer: mp4(4096) });
  await expect(page.getByTestId('video-upload-actions-message')).toContainText(/sess/i);
});

test('the keyboard reaches the tile and the action, Enter opens the picker, and a remove leaves the focus on the tile', async ({ page }) => {
  await page.route('**/api/uploads/video/*/status', (route) => statusAnswer(route, { status: 'ready', durationSeconds: 20, width: 720, height: 1280 }));
  await open(page);
  await startKeyboardAtThePage(page);
  await page.keyboard.press('Tab');
  // eslint-disable-next-line test-flakiness/no-focus-check -- the web-first assertion retries; the rule does not tell it from a one-shot read
  await expect(page.getByTestId('vu-tile-press')).toBeFocused();
  // The press must reach the file input: count the input's click (and cancel it, so no dialog opens).
  await page.locator('input[type="file"]').evaluate((input) => {
    input.addEventListener('click', (event) => {
      event.preventDefault();
      input.setAttribute('data-opened', 'yes');
    });
  });
  await page.keyboard.press('Enter');
  await expect(page.locator('input[type="file"]')).toHaveAttribute('data-opened', 'yes');
  await page.goto('/#/video-upload?state=ready');
  await page.reload();
  await expect(page.getByTestId('vu-tile-ready')).toBeVisible();
  await startKeyboardAtThePage(page);
  await page.keyboard.press('Tab');
  // eslint-disable-next-line test-flakiness/no-focus-check -- the web-first assertion retries; the rule does not tell it from a one-shot read
  await expect(page.getByRole('button', { name: 'Remover vídeo' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('vu-phase')).toHaveText('phase: empty');
  // eslint-disable-next-line test-flakiness/no-focus-check -- the web-first assertion retries; the rule does not tell it from a one-shot read
  await expect(page.getByTestId('vu-tile')).toBeFocused();
  await page.keyboard.press('Tab');
  // eslint-disable-next-line test-flakiness/no-focus-check -- the web-first assertion retries; the rule does not tell it from a one-shot read
  await expect(page.getByTestId('vu-tile-press')).toBeFocused();
  await expect(page.getByTestId('vu-tile-press')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/video-upload/light-focus-ring-390x844.png` });
});

test('the same converting video saved under another product is still followed to ready', async ({ page }) => {
  let asked = 0;
  await page.route('**/api/uploads/video/*/status', (route) => {
    asked += 1;
    return asked < 3 ? statusAnswer(route, { status: 'processing' }) : statusAnswer(route, { status: 'ready', durationSeconds: 20, width: 720, height: 1280 });
  });
  await open(page, 'state=converting');
  await expect(page.getByTestId('vu-tile-converting')).toBeVisible();
  await page.getByTestId('vu-new-subject').click();
  await expect(page.getByTestId('vu-subject')).toHaveText('subject: harness-saved');
  await expect(page.getByTestId('vu-phase')).toHaveText('phase: ready', { timeout: 20_000 });
  await expect(page.getByTestId('vu-saved')).toHaveText('saved: ready');
});

test('a removed video comes back only when the host resets it', async ({ page }) => {
  await page.route('**/api/uploads/video/*/status', (route) => statusAnswer(route, { status: 'ready', durationSeconds: 20, width: 720, height: 1280 }));
  await open(page, 'state=ready');
  await page.getByRole('button', { name: 'Remover vídeo' }).click();
  await expect(page.getByTestId('vu-phase')).toHaveText('phase: empty');
  await page.getByTestId('vu-discard').click();
  await expect(page.getByTestId('vu-phase')).toHaveText('phase: ready');
  await expect(page.getByTestId('vu-saved')).toHaveText('saved: ready');
});
