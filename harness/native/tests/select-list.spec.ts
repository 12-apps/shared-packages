import { expect, test, type Page } from '@playwright/test';

/**
 * A `Select`'S OPEN LIST IS ABOVE THE PAGE — hit-tested, because a covered or
 * clipped option is still "visible" to the DOM. Every option is brought into
 * the list's own view, then the point at its middle has to answer that option.
 */

async function openPage(page: Page, width: number, height: number, mode = 'light'): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto(`/?view=select-list&mode=${mode}`);
  await expect(page.getByTestId('gallery-select-list')).toBeVisible();
}

async function openList(page: Page, id: string): Promise<void> {
  await page.getByTestId(`${id}-select`).scrollIntoViewIfNeeded();
  await page.getByTestId(`${id}-select`).click();
  await expect(page.getByRole('listbox')).toBeVisible();
}

/** The focus is on this element; retried until it is. */
async function expectFocusOn(page: Page, id: string): Promise<void> {
  await expect(page.locator(`[data-testid="${id}"]:focus`)).toHaveCount(1);
}

/** The option values whose middle point answers something else: covered, clipped or off the window. */
async function unreachable(page: Page, id: string): Promise<string[]> {
  return page.evaluate((field) => {
    const options = Array.from(document.querySelectorAll(`[data-testid^="${field}-option-"]`));
    if (options.length === 0) return ['no options drawn'];
    return options
      .filter((option) => {
        // Scrolls the list alone: the page itself may not move to make room.
        const scroller = option.closest('[role="listbox"]')?.firstElementChild;
        scroller?.scroll({ top: (option as HTMLElement).offsetTop - 48 });
        const box = option.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return hit?.closest('[role="option"]') !== option;
      })
      .map((option) => option.getAttribute('data-testid') ?? '');
  }, id);
}

/** The page with no `ScrollView`. Expo's own page never scrolls; this one does, as such an app's does. */
async function openDocument(page: Page): Promise<void> {
  await page.goto('/?view=select-list-document');
  await page.addStyleTag({ content: 'html, body, #root { height: auto } body { overflow: visible }' });
}

/** What is in the page becomes shorter than the window. */
async function shortenPage(page: Page): Promise<void> {
  await page.getByTestId('gallery-select-document').evaluate((content) => (content.style.height = '300px'));
}

async function boxOf(page: Page, id: string): Promise<{ x: number; y: number; width: number; height: number }> {
  return (await page.getByTestId(id).boundingBox()) ?? { x: NaN, y: NaN, width: NaN, height: NaN };
}

const scrollDown = (box: Element, by: number): void => box.scrollBy({ top: by, behavior: 'instant' });

/** Both in one task of the page: the list opens before the scroll has moved anything, however fast either is. */
function scrollAndOpen(box: Element, by: number): void {
  box.scrollBy({ top: by, behavior: 'smooth' });
  box.querySelector<HTMLElement>('[data-testid="scrolled-select"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

/** The list hangs from the field's bottom left corner; retried until it is placed. */
async function expectListOn(page: Page, id: string): Promise<void> {
  await expect(async () => {
    const [list, field] = [await page.getByRole('listbox').boundingBox(), await boxOf(page, `${id}-select`)];
    // The list stands on a whole pixel; a centred dialog's field may not.
    expect(Math.abs((list?.y ?? NaN) - field.y - field.height)).toBeLessThan(1);
    expect(Math.abs((list?.x ?? NaN) - field.x)).toBeLessThan(1);
  }).toPass({ timeout: 5_000 });
}

const KEYS = ['PageDown', 'End', 'ArrowDown', 'ArrowUp'] as const;
type Way = 'wheel' | 'swipe' | (typeof KEYS)[number];

/** Asks the document for a scroll: the wheel beside the open list, a finger on it, or a key. */
async function askForScroll(page: Page, way: Way): Promise<void> {
  if (way === 'wheel') {
    await page.mouse.move(195, 700);
    return page.mouse.wheel(0, 150);
  }
  if (way !== 'swipe') return page.keyboard.press(way);
  const touch = await page.context().newCDPSession(page);
  const at = (y: number) => [{ x: 195, y }];
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(400) });
  for (const y of [360, 300, 240, 180]) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(y) });
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

interface Watched {
  frames: number;
  places: Set<string>;
}

/** Notes, on every frame from now on, where the field is and how far under it the open list hangs. */
async function watchFrames(page: Page, id: string): Promise<void> {
  /* eslint-disable test-flakiness/no-animation-wait -- it waits for nothing: it reads the layout of every frame painted, which is what is under test. */
  await page.evaluate((field) => {
    const watched: Watched = { frames: 0, places: new Set() };
    (window as unknown as { watched: Watched }).watched = watched;
    const look = (): void => {
      const list = document.querySelector('[role="listbox"]')?.getBoundingClientRect();
      const at = document.querySelector(`[data-testid="${field}-select"]`)?.getBoundingClientRect();
      if (list && at) {
        watched.frames += 1;
        watched.places.add(`field ${Math.round(at.y)}, gap ${Math.round(list.y - at.bottom)}`);
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, id);
  /* eslint-enable test-flakiness/no-animation-wait */
}

const watched = (page: Page): Promise<{ frames: number; places: string[] }> =>
  page.evaluate(() => {
    const { frames, places } = (window as unknown as { watched: Watched }).watched;
    return { frames, places: [...places] };
  });

/**
 * The page scrolls, and by this wheel alone. A scroll is drawn some time after
 * it is asked for, so "it has not moved" proves nothing yet: had the page taken
 * anything before this, the field would never rest at just this place.
 */
async function expectOnlyThisScroll(page: Page, id: string, before: number): Promise<void> {
  await page.mouse.move(195, 200);
  await page.mouse.wheel(0, 90);
  await expect.poll(async () => (await boxOf(page, `${id}-select`)).y).toBeCloseTo(before - 90, 0);
}

/** What the page's own code wrote on the two elements that can scroll the window. */
const pageStyles = (page: Page): Promise<string[]> =>
  page.evaluate(() => [document.documentElement, document.body].map((element) => element.style.cssText));

const FRAMES = [
  [390, 844],
  [1280, 800],
  [1920, 1080],
] as const;

test.describe("a Select's open list is above the page", () => {
  for (const mode of ['light', 'dark']) {
    for (const [width, height] of FRAMES) {
      test(`last in a card with a card after it, ${width} ${mode}: every option takes its tap`, async ({ page }) => {
        await openPage(page, width, height, mode);
        await openList(page, 'last');
        await expect.poll(() => unreachable(page, 'last')).toEqual([]);
        await page.getByTestId('last-option-beta').click({ timeout: 5_000 });
        await expect(page.getByTestId('last-value')).toHaveText('Escolhido: beta');
      });
    }
  }

  for (const id of ['clipped', 'scrolled', 'edge', 'many', 'bottom']) {
    test(`${id}: every option is reachable at 320 and 390`, async ({ page }) => {
      for (const width of [320, 390]) {
        await openPage(page, width, 700);
        await openList(page, id);
        await expect.poll(() => unreachable(page, id), `${width}`).toEqual([]);
      }
    });
  }

  test("the list hangs from the field at the field's width, and the field does not move", async ({ page }) => {
    await openPage(page, 390, 844);
    const trigger = page.getByTestId('last-select');
    const before = await trigger.boundingBox();
    await openList(page, 'last');
    await expect(async () => {
      const list = await page.getByRole('listbox').boundingBox();
      expect(list?.x).toBeCloseTo(before?.x ?? 0, 0);
      expect(list?.width).toBeCloseTo(before?.width ?? 0, 0);
      expect(list?.y).toBeCloseTo((before?.y ?? 0) + (before?.height ?? 0), 0);
    }).toPass();
    expect(await trigger.boundingBox()).toEqual(before);
  });

  test('a tap elsewhere closes it and reaches nothing under it', async ({ page }) => {
    await openPage(page, 390, 844);
    await openList(page, 'last');
    // The middle of a button that opens a dialog, in view beside the list.
    const box = await page.getByTestId('list-dialog-open').boundingBox();
    const [x, y] = [(box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2];
    await page.mouse.click(x, y);
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expectFocusOn(page, 'last-select');
    await expect(page.getByTestId('last-value')).toHaveText('Escolhido: ');
    await expect(page.getByTestId('list-dialog')).toHaveCount(0);
    // The same tap with the list gone presses it.
    await page.mouse.click(x, y);
    await expect(page.getByTestId('list-dialog')).toBeVisible();
  });

  test('the keyboard opens, picks and comes back to the field', async ({ page }) => {
    await openPage(page, 390, 844);
    await page.getByTestId('last-select').press('ArrowDown');
    await expectFocusOn(page, 'last-option-alfa');
    await page.keyboard.press('Tab');
    await expectFocusOn(page, 'last-option-beta');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('last-value')).toHaveText('Escolhido: beta');
    await expectFocusOn(page, 'last-select');
    // Open again on the chosen one.
    await page.keyboard.press('Space');
    await expectFocusOn(page, 'last-option-beta');
  });

  test('in a dialog every option is reachable, and Escape closes the list before the dialog', async ({ page }) => {
    for (const width of [390, 1280]) {
      await openPage(page, width, 800);
      await page.getByTestId('list-dialog-open').click();
      await openList(page, 'in-dialog');
      await expect.poll(() => unreachable(page, 'in-dialog'), `${width}`).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('listbox')).toHaveCount(0);
      await expectFocusOn(page, 'in-dialog-select');
      await expect(page.getByTestId('list-dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('list-dialog')).toHaveCount(0);
    }
  });

  for (const [dialog, field, chosen] of [
    ['list-dialog', 'usable-few', 'beta'],
    ['list-dialog', 'usable-many', 'n30'],
    ['plain-dialog', 'plain-few', 'beta'],
    ['plain-dialog', 'plain-many', 'n30'],
  ] as const) {
    test(`${field}, in a dialog: the list opens on the chosen option, and Enter keeps it`, async ({ page }) => {
      await openPage(page, 390, 844);
      await page.getByTestId(`${dialog}-open`).click();
      for (const way of ['Enter', 'Space', 'ArrowDown', 'click']) {
        if (way === 'click') await page.getByTestId(`${field}-select`).click();
        else await page.getByTestId(`${field}-select`).press(way);
        await expectFocusOn(page, `${field}-option-${chosen}`);
        await expect(page.getByTestId(`${field}-option-${chosen}`)).toBeInViewport({ ratio: 1 });
        await page.keyboard.press('Enter');
        await expect(page.getByRole('listbox')).toHaveCount(0);
        await expect(page.getByTestId(`${field}-value`), way).toHaveText(`Escolhido: ${chosen}`);
        await expectFocusOn(page, `${field}-select`);
      }
    });
  }

  test('the list goes with the field when the window changes size', async ({ page }) => {
    await openPage(page, 1280, 800);
    await openList(page, 'last');
    await page.setViewportSize({ width: 390, height: 700 });
    await expect(async () => {
      const [list, field] = [await page.getByRole('listbox').boundingBox(), await page.getByTestId('last-select').boundingBox()];
      expect(list?.width).toBeCloseTo(field?.width ?? 0, 0);
    }).toPass();
    await expect.poll(() => unreachable(page, 'last')).toEqual([]);
  });

  test('the list opened while a scroll of the box around the field still runs goes with the field', async ({ page }) => {
    await openPage(page, 390, 844);
    const listBox = page.getByTestId('list-scroller');
    await listBox.evaluate(scrollDown, 100);
    const before = (await boxOf(page, 'scrolled-select')).y;
    await listBox.evaluate(scrollAndOpen, 130);
    await expect.poll(async () => (await boxOf(page, 'scrolled-select')).y).toBeCloseTo(before - 130, 0);
    await expectListOn(page, 'scrolled');
  });

  for (const [place, open, field, above] of [
    ['a page whose document scrolls', openDocument, 'last', 'document-above'],
    ['a scrolled box', (page: Page) => openPage(page, 390, 844), 'scrolled', 'scroller-above'],
  ] as const) {
    test(`in ${place}, the list goes with a field pushed down by what grows above it`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await open(page);
      await openList(page, field);
      await expectListOn(page, field);
      const before = (await boxOf(page, `${field}-select`)).y;
      await page.getByTestId(above).evaluate((content) => (content.style.height = `${content.clientHeight + 80}px`));
      expect((await boxOf(page, `${field}-select`)).y).toBeCloseTo(before + 80, 0);
      await expectListOn(page, field);
    });
  }

  test('the page does not scroll away from under an open list', async ({ page }) => {
    await openPage(page, 390, 500);
    const field = page.getByTestId('last-select');
    const before = await field.boundingBox();
    await openList(page, 'last');
    await page.mouse.move(195, 490);
    await page.mouse.wheel(0, 150);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    // A scroll is drawn some time after its wheel, so "it has not moved" proves nothing yet. The
    // second wheel is a different size: had the page taken the first, it would never rest here.
    await page.mouse.wheel(0, 100);
    await expect.poll(async () => (await field.boundingBox())?.y).toBeCloseTo((before?.y ?? 0) - 100, 0);
  });

  for (const way of ['wheel', 'swipe', ...KEYS] as const) {
    test(`on a page whose document scrolls, ${way} moves neither the page nor the list on any frame`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
      const page = await context.newPage();
      await openDocument(page);
      // Room to scroll up as well.
      const top = (await boxOf(page, 'last-select')).y;
      await expectOnlyThisScroll(page, 'last', top);
      const before = (await boxOf(page, 'last-select')).y;
      await openList(page, 'last');
      await expectListOn(page, 'last');
      await watchFrames(page, 'last');
      await askForScroll(page, way);
      await expect.poll(async () => (await watched(page)).frames).toBeGreaterThan(30);
      expect((await watched(page)).places).toEqual([`field ${Math.round(before)}, gap 0`]);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('listbox')).toHaveCount(0);
      await expectOnlyThisScroll(page, 'last', before);
      await context.close();
    });
  }

  for (const rule of ['html { overflow: visible }', 'html { overflow-x: hidden }', 'html { overflow-y: scroll }', 'body { overflow-y: auto !important }']) {
    test(`however the list closes, the page scrolls again, with its styles as they were: ${rule}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const closings: Record<string, () => Promise<void>> = {
        Escape: () => page.keyboard.press('Escape'),
        'a tap outside': () => page.mouse.click(195, 60),
        'a pick': async () => {
          await page.getByTestId('low-option-beta').click();
        },
        'the field gone': () => page.getByTestId('remove-low').dispatchEvent('click'),
      };
      for (const [closing, close] of Object.entries(closings)) {
        await openDocument(page);
        await page.addStyleTag({ content: rule });
        await page.locator('body').evaluate((body) => body.style.setProperty('overflow-x', 'clip', 'important'));
        const [styles, before] = [await pageStyles(page), (await boxOf(page, 'last-select')).y];
        await openList(page, 'low');
        expect(await pageStyles(page), closing).not.toEqual(styles);
        await page.mouse.move(195, 200);
        await page.mouse.wheel(0, 150);
        await close();
        await expect(page.getByRole('listbox')).toHaveCount(0);
        expect(await pageStyles(page), closing).toEqual(styles);
        await expectOnlyThisScroll(page, 'last', before);
      }
    });
  }

  for (const [dialog, field] of [
    ['list-dialog', 'in-dialog'],
    ['plain-dialog', 'plain-few'],
  ] as const) {
    test(`with a scrollbar that takes room, neither the page nor ${dialog} under the list moves or resizes`, async ({
      playwright,
      launchOptions,
      baseURL,
    }) => {
      // Playwright hides every scrollbar; Windows, Linux and some Macs do not.
      const browser = await playwright.chromium.launch({ ...launchOptions, ignoreDefaultArgs: ['--hide-scrollbars'] });
      const page = await browser.newPage({ baseURL, viewport: { width: 900, height: 700 } });
      await openDocument(page);
      expect(await page.locator('html').evaluate((html) => html.clientWidth)).toBeLessThan(900);
      await page.getByTestId(`${dialog}-open`).click();
      await expect(page.getByTestId(dialog)).toBeVisible();
      const boxes = () => Promise.all([dialog, `${field}-select`, 'last-select'].map((id) => boxOf(page, id)));
      const before = await boxes();
      await openList(page, field);
      await expectListOn(page, field);
      expect(await boxes()).toEqual(before);
      await page.mouse.move(20, 600);
      await page.mouse.wheel(0, 150);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('listbox')).toHaveCount(0);
      expect(await boxes()).toEqual(before);
      await browser.close();
    });
  }

  for (const [change, act, css] of [
    ['the window grows until the page needs no scrollbar', (page: Page) => page.setViewportSize({ width: 900, height: 3000 }), 'body { margin: 0 }'],
    ['the content shrinks', shortenPage, 'body { margin: 0 }'],
    ['the content shrinks in a body as tall as the window', shortenPage, 'html, body, #root { height: 100% }'],
  ] as const) {
    test(`with a scrollbar that takes room, the window has its whole width again once ${change}`, async ({ playwright, launchOptions, baseURL }) => {
      const browser = await playwright.chromium.launch({ ...launchOptions, ignoreDefaultArgs: ['--hide-scrollbars'] });
      const page = await browser.newPage({ baseURL, viewport: { width: 900, height: 700 } });
      await openDocument(page);
      await page.addStyleTag({ content: css });
      const width = page.getByTestId('window-width');
      await expect(width).toHaveText(String(await page.locator('html').evaluate((html) => html.clientWidth)));
      await expect(width).not.toHaveText('900');
      await openList(page, 'last');
      await act(page);
      await expect(width).toHaveText('900');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('listbox')).toHaveCount(0);
      await expect(width).toHaveText('900');
      await browser.close();
    });
  }

  test('on a phone with a page wider than its screen, the window keeps the width of the screen', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 500 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await openDocument(page);
    await page.addStyleTag({ content: 'body { width: 600px }' });
    await openList(page, 'last');
    // The soft keyboard goes away.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => page.evaluate(() => window.visualViewport?.height)).toBe(844);
    await expect(page.getByTestId('window-width')).toHaveText('390');
    expect((await boxOf(page, 'last-option-alfa')).width).toBeGreaterThan(300);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(page.getByTestId('window-width')).toHaveText('390');
    await context.close();
  });

  for (const [width, height] of [
    [390, 420],
    [844, 390],
  ] as const) {
    test(`a window that becomes ${width}x${height} keeps the list inside, and closing it does not jump the page`, async ({ page }) => {
      for (const closing of ['Escape', 'tap', 'pick']) {
        await page.setViewportSize({ width: 390, height: 844 });
        await openDocument(page);
        await openList(page, 'low');
        await page.setViewportSize({ width, height });
        await expect.poll(() => unreachable(page, 'low')).toEqual([]);
        const list = (await page.getByRole('listbox').boundingBox()) ?? { y: NaN, height: NaN };
        expect(list.y).toBeGreaterThanOrEqual(0);
        expect(list.y + list.height).toBeLessThanOrEqual(height);
        // The field itself is off the window by now.
        const before = (await boxOf(page, 'low-select')).y;
        expect(before).toBeGreaterThan(height);
        if (closing === 'Escape') await page.keyboard.press('Escape');
        else if (closing === 'tap') await page.mouse.click(8, 8);
        else await page.getByTestId('low-option-beta').click();
        await expect(page.getByRole('listbox')).toHaveCount(0);
        await expectFocusOn(page, 'low-select');
        await expectOnlyThisScroll(page, 'low', before);
      }
    });
  }
});
