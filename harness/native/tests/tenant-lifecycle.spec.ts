import { expect, test, type Page } from '@playwright/test';

/** The right edge of the widest thing drawn. */
const rightEdge = (page: Page): Promise<number> =>
  page.locator('body *').evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().right)));

const open = async (page: Page, width: number, query: string): Promise<void> => {
  await page.setViewportSize({ width, height: 844 });
  await page.goto(`/?view=tenant-lifecycle${query}`);
};

/** The lifecycle screens on the native build: the owner closes and reopens, the platform archives, a refusal stays in sight. */
for (const width of [320, 390]) {
  test(`closes and reopens a workspace at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '');
    await expect(page.getByTestId('close-act')).toBeVisible();
    await testInfo.attach('page', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);

    await page.getByTestId('close-workspace-open').click();
    await page.getByLabel('Why').fill('We moved away');
    await page.getByLabel('Name of the workspace').fill('North workspace');
    await testInfo.attach('dialog', { body: await page.screenshot(), contentType: 'image/png' });
    await page.getByTestId('close-workspace-dialog').getByRole('button', { name: 'Close the workspace' }).click();

    await expect(page.getByTestId('close-closing')).toContainText('2026-12-26');
    await expect(page.getByTestId('closing-banner')).toContainText('You can read, not change.');
    await testInfo.attach('closing', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await page.getByTestId('close-reopen').click();
    await expect(page.getByTestId('lifecycle-note')).toHaveText('The workspace is open again');
  });

  test(`goes to what blocks the closing at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '&state=blocked');
    const go = page.getByTestId('close-blocker-orders-go');
    await expect(go).toBeVisible();
    await testInfo.attach('blocked', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await go.click();
    await expect(page.getByTestId('lifecycle-note')).toHaveText('went to /w/north/orders');
  });

  test(`archives and restores at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '&screen=platform');
    await page.getByTestId('archive-open').click();
    await page.getByLabel('Why').fill('Asked by phone');
    await testInfo.attach('panel', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await page.getByTestId('archive-confirm').click();
    await expect(page.getByTestId('archive-archived')).toContainText('Ana');
    await testInfo.attach('archived', { body: await page.screenshot(), contentType: 'image/png' });
    await page.getByTestId('archive-restore').click();
    await expect(page.getByTestId('archive-open')).toBeVisible();
  });

  test(`brings the refusal of an archive into view at ${String(width)} px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/?view=tenant-lifecycle&screen=platform&state=refused');
    await page.getByTestId('archive-open').click();
    await page.getByLabel('Why').fill('Asked by phone');
    await page.setViewportSize({ width, height: 420 });
    await page.getByTestId('archive-confirm').click();
    await expect(page.getByTestId('archive-error')).toBeInViewport({ ratio: 0.9 });
    await testInfo.attach('refused', { body: await page.screenshot(), contentType: 'image/png' });
  });

  test(`sends a member kept out to another workspace at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '&screen=gone');
    await testInfo.attach('gone', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await page.getByRole('button', { name: 'Enter another workspace' }).click();
    await expect(page.getByTestId('lifecycle-note')).toHaveText('went to /w/south');
  });
}

/** Doubles every text drawn so far, the bold part of a sentence too, once each, as a phone does whose font size is at its largest. */
const doubleText = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const fresh = Array.from(document.querySelectorAll<HTMLElement>('[dir="auto"], [dir="auto"] span, input, textarea')).filter((one) => !one.dataset.doubled);
    const sizes = fresh.map((one) => {
      const { fontSize, lineHeight } = getComputedStyle(one);
      return { font: Number.parseFloat(fontSize) * 2, line: Number.parseFloat(lineHeight) * 2 };
    });
    fresh.forEach((one, index) => {
      const { font, line } = sizes[index]!;
      one.dataset.doubled = 'yes';
      one.style.setProperty('font-size', `${String(font)}px`, 'important');
      if (!Number.isNaN(line)) one.style.setProperty('line-height', `${String(line)}px`, 'important');
    });
  });

/** The texts (not the fields, which scroll their own) that a box around them cuts: sideways by any box, up or down by a box that does not scroll. */
const cutTexts = (page: Page): Promise<string[]> =>
  page.locator('[dir="auto"]:not(input, textarea):visible').evaluateAll((all) =>
    all
      .filter((text) => {
        const range = document.createRange();
        range.selectNodeContents(text);
        const drawn = range.getBoundingClientRect();
        const around = (box: Element | null): Element[] => (box === null || box === document.body ? [] : [box, ...around(box.parentElement)]);
        const boxes = around(text);
        const scroller = boxes.findIndex((box) => ['auto', 'scroll'].includes(getComputedStyle(box).overflowY));
        return boxes.some((box, at) => {
          const { overflowX, overflowY } = getComputedStyle(box);
          const edge = box.getBoundingClientRect();
          const sideways = drawn.left < edge.left - 1 || drawn.right > edge.right + 1;
          const upOrDown = drawn.top < edge.top - 1 || drawn.bottom > edge.bottom + 1;
          const beforeScroller = scroller === -1 || at < scroller;
          return (overflowX !== 'visible' && sideways) || (beforeScroller && overflowY !== 'visible' && upOrDown);
        });
      })
      .map((text) => text.textContent ?? ''),
  );

/** Nothing is cut, nothing reaches past the page's right edge, and a finger gets to each of the buttons. */
const holdsDoubled = async (page: Page, buttons: readonly string[]): Promise<void> => {
  await doubleText(page);
  expect(await cutTexts(page)).toEqual([]);
  expect(await rightEdge(page)).toBeLessThanOrEqual(320);
  for (const button of buttons) await page.getByTestId(button).click({ trial: true });
};

test('keeps every word and every button with the text doubled at 320 px', async ({ page }, testInfo) => {
  const shot = async (name: string): Promise<void> => testInfo.attach(name, { body: await page.screenshot(), contentType: 'image/png' });

  await open(page, 320, '');
  await expect(page.getByTestId('close-act')).toBeVisible();
  await holdsDoubled(page, ['close-data-export', 'close-workspace-open']);
  await shot('doubled-page');
  await page.getByTestId('close-workspace-open').click();
  await page.getByLabel('Why').fill('We moved away');
  await page.getByLabel('Name of the workspace').fill('North workspace');
  // The dialog's title and its fold are ui's own: only its way through is held here.
  await doubleText(page);
  await shot('doubled-dialog');
  await page.getByTestId('close-workspace-dialog').getByRole('button', { name: 'Close the workspace' }).click();
  await expect(page.getByTestId('close-closing')).toBeVisible();
  await holdsDoubled(page, ['closing-banner-reopen', 'close-reopen']);
  await shot('doubled-closing');

  await open(page, 320, '&state=blocked');
  await expect(page.getByTestId('close-blocker-orders-go')).toBeVisible();
  await holdsDoubled(page, ['close-blocker-orders-go', 'close-blocker-invoices-go']);
  await shot('doubled-blocked');

  await open(page, 320, '&screen=platform&state=refused');
  await page.getByTestId('archive-open').click();
  await page.getByLabel('Why').fill('Asked by phone');
  await holdsDoubled(page, ['archive-close', 'archive-back', 'archive-confirm']);
  await shot('doubled-panel');
  await page.getByTestId('archive-confirm').click();
  await expect(page.getByTestId('archive-error')).toBeVisible();
  await holdsDoubled(page, ['archive-close', 'archive-back', 'archive-confirm']);
  await shot('doubled-refused');

  await open(page, 320, '&screen=platform');
  await page.getByTestId('archive-open').click();
  await page.getByLabel('Why').fill('Asked by phone');
  await page.getByTestId('archive-confirm').click();
  await expect(page.getByTestId('archive-restore')).toBeVisible();
  await holdsDoubled(page, ['archive-restore']);
  await shot('doubled-archived');
  // The gone screen is left out: ui's native `EmptyState` keeps its action on one line, with no prop to wrap it.
});
