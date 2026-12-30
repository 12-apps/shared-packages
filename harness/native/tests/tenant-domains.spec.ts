import { expect, test, type Page } from '@playwright/test';

/** The right edge of the widest thing drawn. */
const rightEdge = (page: Page): Promise<number> =>
  page.locator('body *').evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().right)));

const open = async (page: Page, width: number, query: string): Promise<void> => {
  await page.setViewportSize({ width, height: 844 });
  await page.goto(`/?view=tenant-domains${query}`);
};

/** A live domain's row, and a removed one's, by a name only it shows. */
const row = (page: Page, name: string) => page.getByTestId('domain-row').filter({ hasText: name });
const removedRow = (page: Page, name: string) => page.getByTestId('domain-removed-row').filter({ hasText: name });
/** The row of the one domain with a single record left to publish. */
const oneRecord = (page: Page) => row(page, 'Point the domain here with one A record');

/** How far a row's head is under the top edge of the page's scroller. */
const topOf = async (page: Page, name: string): Promise<number> => {
  const [edge, box] = await Promise.all([page.getByTestId('app-root').boundingBox(), row(page, name).boundingBox()]);
  return (box?.y ?? Number.NaN) - (edge?.y ?? Number.NaN);
};

/** How far each record's copy button ends from its field's lower edge. */
const copyOffsets = (page: Page): Promise<number[]> =>
  page.getByTestId('domain-record-copy').evaluateAll((all) =>
    all.map((button) => {
      let around = button.parentElement;
      while (around !== null && around.querySelector('input') === null) around = around.parentElement;
      const field = around?.querySelector('input')?.getBoundingClientRect();
      return Math.abs((field?.bottom ?? Number.NaN) - button.getBoundingClientRect().bottom);
    }),
  );

/** How far the middle of a button is from the middle of the row it stands in. */
const offMiddle = async (page: Page, button: string, line: string): Promise<number> => {
  const [one, whole] = await Promise.all([page.getByTestId(button).boundingBox(), page.getByTestId(line).boundingBox()]);
  const middle = (box: typeof one): number => (box === null ? Number.NaN : box.y + box.height / 2);
  return Math.abs(middle(one) - middle(whole));
};

const note = (page: Page) => page.getByTestId('domains-note');

/** The domains card and the network overview on the native build: the writes run, a refusal and a restored row come into view, a place opens. */
for (const width of [320, 390]) {
  test(`verifies, copies and restores a domain at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '');
    await expect(page.getByTestId('domain-row')).toHaveCount(3);
    await testInfo.attach('domains', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);

    // Each record's button stands level with its field, not with the label above it.
    const offsets = await copyOffsets(page);
    expect(offsets.length).toBeGreaterThan(0);
    for (const offset of offsets) expect(offset).toBeLessThanOrEqual(1);

    await oneRecord(page).getByTestId('domain-record-copy').click();
    await row(page, 'example.org + www').getByTestId('domain-verify').click();
    await expect(note(page)).toHaveText('verify new');
    await expect(row(page, 'example.org + www').getByTestId('domain-status')).toHaveText('Active');

    await removedRow(page, 'example.net + www').getByTestId('domain-restore').click();
    await expect(note(page)).toHaveText('restore gone');
    await expect(page.getByTestId('domain-row')).toHaveCount(4);
    // Its head stops 16 px under the scroller's top edge.
    await expect.poll(() => topOf(page, 'example.net + www')).toBeCloseTo(16, 0);
    await testInfo.attach('restored', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
  });

  test(`brings a refused restore into view at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '&state=refused');
    const restore = removedRow(page, 'example.net + www').getByTestId('domain-restore');
    await restore.scrollIntoViewIfNeeded();
    await page.setViewportSize({ width, height: 420 });
    await restore.click();
    await expect(page.getByTestId('domain-restore-error')).toBeInViewport({ ratio: 0.9 });
    await testInfo.attach('refused', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
  });

  test(`opens a place, comes back and reads a notice at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '&screen=network');
    await expect(page.getByTestId('tenant-overview-table')).toBeVisible();
    await testInfo.attach('network', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    expect(await offMiddle(page, 'tenant-overview-see-n4', 'tenant-overview-notice-n4')).toBeLessThanOrEqual(1);
    await page.getByTestId('tenant-overview-see-n4').click();
    await expect(note(page)).toHaveText('saw n4');
    await page.getByTestId('tenant-overview-open-coast').click();
    await expect(page.getByTestId('tenant-overview-title')).toHaveText('Coast');
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await page.getByTestId('tenant-overview-path-all').click();
    await expect(page.getByTestId('tenant-overview-title')).toHaveText('All workspaces');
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
  const shot = async (name: string): Promise<void> => testInfo.attach(name, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });

  await open(page, 320, '');
  await expect(page.getByTestId('domain-row')).toHaveCount(3);
  await doubleText(page);
  expect(await cutTexts(page)).toEqual([]);
  expect(await rightEdge(page)).toBeLessThanOrEqual(320);
  for (const button of ['domain-record-copy', 'domain-verify', 'domain-remove']) {
    await oneRecord(page).getByTestId(button).click({ trial: true });
  }
  await removedRow(page, 'example.net + www').getByTestId('domain-restore').click({ trial: true });
  await shot('doubled-domains');

  await open(page, 320, '&state=refused');
  await removedRow(page, 'example.net + www').getByTestId('domain-restore').click();
  await expect(page.getByTestId('domain-restore-error')).toBeVisible();
  await holdsDoubled(page, []);
  await shot('doubled-refused');

  await open(page, 320, '&screen=network');
  await expect(page.getByTestId('tenant-overview-table')).toBeVisible();
  await holdsDoubled(page, ['tenant-overview-see-n1', 'tenant-overview-toggle-coast', 'tenant-overview-open-coast']);
  await shot('doubled-network');
});
