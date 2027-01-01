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
      const field = button.closest('div:has(input)')?.querySelector('input')?.getBoundingClientRect();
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
  test(`verifies, copies and restores a domain at ${String(width)} px`, async ({ page, context }, testInfo) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await open(page, width, '');
    await expect(page.getByTestId('domain-row')).toHaveCount(3);
    await testInfo.attach('domains', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);

    // Each record's button stands level with its field, not with the label above it.
    const offsets = await copyOffsets(page);
    expect(offsets.length).toBeGreaterThan(0);
    for (const offset of offsets) expect(offset).toBeLessThanOrEqual(1);

    await oneRecord(page).getByTestId('domain-record-copy').click();
    await expect(oneRecord(page).getByTestId('domain-record-copy')).toHaveText('Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('203.0.113.10');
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

  for (const [state, words] of [
    ['down-rate', 'It is still down. Wait a few minutes'],
    ['down-plan', 'This domain is down, and your plan does not verify it again.'],
  ] as const) {
    test(`refuses the verify of a domain taken down (${state}) in its own words at ${String(width)} px`, async ({ page }, testInfo) => {
      await open(page, width, `&state=${state}`);
      await page.getByTestId('domain-verify').click();
      await expect(page.getByTestId('domains-error')).toContainText(words);
      await testInfo.attach(state, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
      expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    });
  }

  test(`ends a verify's answer when the row moves on by itself at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '&state=answer-ends');
    await page.getByTestId('domain-verify').click();
    await expect(page.getByTestId('domain-verify-txt')).toContainText('We still do not find the record.');
    await testInfo.attach('answer-told', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
    // The keyboard is on the answer's own close, and the server acts with no press of the person: Verificar takes the focus.
    await page.getByTestId('domain-verify-txt-close').press('Shift');
    await page.getByTestId('domains-server-found').dispatchEvent('click');
    await expect(page.getByTestId('domain-verify-txt')).toHaveCount(0);
    await expect(page.locator('[data-testid="domain-verify"]:focus')).toHaveCount(1);
    await expect(page.getByTestId('domain-verify-found')).toHaveCount(0);
    await testInfo.attach('answer-ended', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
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
        // Word by word: the space a line breaks at hangs past its end, and nothing is drawn there.
        const words: DOMRect[] = [];
        const nodes = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
        while (nodes.nextNode()) {
          for (const word of (nodes.currentNode.textContent ?? '').matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(nodes.currentNode, word.index);
            range.setEnd(nodes.currentNode, word.index + word[0].length);
            words.push(...Array.from(range.getClientRects()));
          }
        }
        const around = (box: Element | null): Element[] => (box === null || box === document.body ? [] : [box, ...around(box.parentElement)]);
        const boxes = around(text);
        const scroller = boxes.findIndex((box) => ['auto', 'scroll'].includes(getComputedStyle(box).overflowY));
        return boxes.some((box, at) => {
          const { overflowX, overflowY } = getComputedStyle(box);
          const edge = box.getBoundingClientRect();
          const sideways = words.some((drawn) => drawn.left < edge.left - 1 || drawn.right > edge.right + 1);
          const upOrDown = words.some((drawn) => drawn.top < edge.top - 1 || drawn.bottom > edge.bottom + 1);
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

/** The table's names and figures whose words leave the card's inner edge, and the figures drawn on more than one line. */
const strayCells = (page: Page): Promise<string[]> =>
  page.getByTestId('tenant-overview-table').evaluate((card) => {
    const edge = card.querySelector('[data-testid="tenant-overview-rows"]')!.getBoundingClientRect();
    // Word by word: the space a line breaks at hangs past its end, and nothing is drawn there.
    const words = (text: Element): DOMRect[] => {
      const node = text.firstChild!;
      return Array.from((node.textContent ?? '').matchAll(/\S+/g)).flatMap((word) => {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        return Array.from(range.getClientRects());
      });
    };
    const all = Array.from(card.querySelectorAll('[data-testid^="tenant-overview-name-"], [data-testid^="tenant-overview-cell-"]'));
    return all.flatMap((text) => {
      const boxes = words(text);
      const name = text.getAttribute('data-testid') ?? '';
      const leaves = boxes.length === 0 || boxes.some((box) => box.left < edge.left - 1 || box.right > edge.right + 1);
      const splits = name.includes('-cell-') && new Set(boxes.map((box) => Math.round(box.top))).size > 1;
      return [...(leaves ? [`${name} leaves the card`] : []), ...(splits ? [`${name} splits`] : [])];
    });
  });

/** How far each figure's right edge is from its column header's. */
const offHeader = (page: Page, header: string, figure: string): Promise<number[]> =>
  page.getByTestId('tenant-overview-table').evaluate(
    (card, [title, key]) => {
      const head = Array.from(card.querySelectorAll('[dir="auto"]')).find((one) => one.textContent === title);
      const right = head?.getBoundingClientRect().right ?? Number.NaN;
      return Array.from(card.querySelectorAll(`[data-testid$="-${key}"][data-testid^="tenant-overview-cell-"]`)).map((one) =>
        Math.abs(one.getBoundingClientRect().right - right),
      );
    },
    [header, figure] as const,
  );

for (const width of [320, 390]) {
  for (const state of ['all', 'long']) {
    test(`keeps each name and each whole figure in the card at ${String(width)} px, ${state}`, async ({ page }, testInfo) => {
      const shot = async (name: string): Promise<void> => testInfo.attach(name, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
      await open(page, width, `&screen=network&state=${state}`);
      await page.getByTestId('tenant-overview-toggle-inland').click();
      await expect(page.getByTestId('tenant-overview-name-hill')).toBeVisible();
      await shot('normal');
      expect(await strayCells(page)).toEqual([]);
      for (const [header, figure] of [['Visits', 'visits'], ['Open', 'open']] as const) {
        const offsets = await offHeader(page, header, figure);
        expect(offsets.length).toBeGreaterThan(0);
        for (const offset of offsets) expect(offset).toBeLessThanOrEqual(1);
      }

      await doubleText(page);
      await shot('doubled');
      expect(await strayCells(page)).toEqual([]);
      expect(await cutTexts(page)).toEqual([]);
      expect(await rightEdge(page)).toBeLessThanOrEqual(width);
      await page.getByTestId('tenant-overview-open-hill').click({ trial: true });

      // The open place: its path, its title and its own table, their texts doubled as they come.
      await page.getByTestId('tenant-overview-open-coast').click();
      await expect(page.getByTestId('tenant-overview-path-all')).toBeVisible();
      await doubleText(page);
      await shot('doubled-place');
      expect(await strayCells(page)).toEqual([]);
      expect(await cutTexts(page)).toEqual([]);
      expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    });
  }
}

for (const [state, figure] of [['reais', 'R$ 9.999.999'], ['cents', 'R$ 9.999.999,00']] as const) {
  test(`keeps a currency figure of seven digits on one line under its header at 390 px, ${state}`, async ({ page }, testInfo) => {
    await open(page, 390, `&screen=network&state=${state}`);
    // The workspace's own figure, and the sum of the group it is in.
    for (const row of ['harbour', 'coast']) await expect(page.getByTestId(`tenant-overview-cell-${row}-visits`)).toHaveText(figure);
    await testInfo.attach('normal', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
    expect(await strayCells(page)).toEqual([]);
    for (const [header, key] of [['Visits', 'visits'], ['Open', 'open']] as const) {
      const offsets = await offHeader(page, header, key);
      expect(offsets.length).toBeGreaterThan(0);
      for (const offset of offsets) expect(offset).toBeLessThanOrEqual(1);
    }
    expect(await rightEdge(page)).toBeLessThanOrEqual(390);
  });
}

test('keeps the two figure columns side by side at 320 px, in the header and in each row', async ({ page }) => {
  await open(page, 320, '&screen=network&state=all');
  // FUT-9635 R2: two cells of 124 and their gap were 2 px wider than the card's line, so each row stacked its figures.
  const tops = await page.getByTestId('tenant-overview-table').evaluate((card) => {
    const top = (one: Element | undefined): number => Math.round(one?.getBoundingClientRect().top ?? Number.NaN);
    const head = (title: string): number => top(Array.from(card.querySelectorAll('[dir="auto"]')).find((one) => one.textContent === title));
    const cells = (key: string): number[] => Array.from(card.querySelectorAll(`[data-testid$="-${key}"][data-testid^="tenant-overview-cell-"]`)).map(top);
    return { header: [head('Visits'), head('Open')], visits: cells('visits'), open: cells('open') };
  });
  expect(tops.visits.length).toBeGreaterThan(0);
  expect(tops.header[0]).toBe(tops.header[1]);
  expect(tops.visits).toEqual(tops.open);
  expect(await strayCells(page)).toEqual([]);
});

for (const [width, stacked] of [[320, true], [390, false]] as const) {
  test(`keeps each figure under its label beside one wider than its column at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '&screen=network&state=wide');
    await expect(page.getByTestId('tenant-overview-cell-harbour-visits')).toHaveText('R$ 99.999.999,00');
    // FUT-9782: that row stacked its figures alone, under a header that stayed side by side.
    const arranged = (): Promise<string[]> =>
      page.getByTestId('tenant-overview-table').evaluate((card) => {
        const top = (one: Element | undefined | null): number => one?.getBoundingClientRect().top ?? Number.NaN;
        const way = (first: number, second: number): string => (Math.abs(first - second) <= 1 ? 'side by side' : first < second ? 'stacked' : 'out of order');
        const head = (title: string): number => top(Array.from(card.querySelectorAll('[dir="auto"]')).find((one) => one.textContent === title));
        const rows = Array.from(card.querySelectorAll('[data-testid^="tenant-overview-cell-"][data-testid$="-visits"]')).map((one) =>
          way(top(one), top(card.querySelector(`[data-testid="${(one.getAttribute('data-testid') ?? '').replace(/-visits$/, '-open')}"]`))),
        );
        return [way(head('Visits'), head('Open')), ...rows];
      });
    await expect.poll(async () => [...new Set(await arranged())]).toEqual([stacked ? 'stacked' : 'side by side']);
    expect((await arranged()).length).toBeGreaterThan(3);
    await testInfo.attach('wide', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
    for (const [header, key] of [['Visits', 'visits'], ['Open', 'open']] as const) {
      for (const offset of await offHeader(page, header, key)) expect(offset).toBeLessThanOrEqual(1);
    }
    expect(await strayCells(page)).toEqual([]);
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
  });
}
