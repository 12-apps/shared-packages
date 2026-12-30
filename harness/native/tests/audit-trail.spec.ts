import { expect, test, type Page } from '@playwright/test';

/**
 * The audit trail on the native build (FUT-7309): the actor over the action,
 * every name whole and readable at a phone's width, whatever its length.
 */
for (const width of [320, 390]) {
  test(`draws the trail at ${String(width)} px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/?view=audit-trail');

    await expect(page.locator('[data-testid^="audit-log-actor-action-trail-"]')).toHaveCount(3);
    await expect(page.getByTestId('audit-log-action-trail-0')).toHaveText('Lamp extinguished');
    await testInfo.attach('trail', { body: await page.screenshot(), contentType: 'image/png' });

    // The cell clips what is past it: no name reaches its edge, so none is cut.
    const past = await page.locator('[data-testid^="audit-log-actor-trail-"]').evaluateAll((names) =>
      names.map((name) => {
        const words = document.createRange();
        words.selectNodeContents(name);
        const cell = name.closest('[role="gridcell"]');
        if (!cell) throw new Error('a name outside a cell');
        return Math.round(words.getBoundingClientRect().right - cell.getBoundingClientRect().right);
      }),
    );
    expect(past).toHaveLength(3);
    for (const px of past) expect(px).toBeLessThanOrEqual(0);

    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the point: nothing overflows the width under test, which the test itself sets.
    const pageScroll = await page.locator('html').evaluate((root) => root.scrollWidth - root.clientWidth);
    expect(pageScroll).toBe(0);
  });
}

/** Draws the grid's text at `scale` times its size: react-native-web leaves the reader's text size out. */
const enlarge = (page: Page, scale: number): Promise<void> =>
  page.locator('[role="gridcell"] *, [role="gridcell"], [role="columnheader"] *').evaluateAll((elements, by) => {
    // All read before any is written: a size set on a cell is inherited by what it holds.
    const sizes = elements.map((element) => {
      const { fontSize, lineHeight } = getComputedStyle(element);
      return { style: (element as HTMLElement).style, font: Number.parseFloat(fontSize), line: Number.parseFloat(lineHeight) };
    });
    for (const { style, font, line } of sizes) {
      style.fontSize = `${String(font * by)}px`;
      if (line) style.lineHeight = `${String(line * by)}px`;
    }
  }, scale);

/** The words of up to 16 characters in the cells and headers, and whether each is broken inside or clipped. */
const shortWords = (page: Page): Promise<{ word: string; whole: boolean }[]> =>
  page.locator('[role="gridcell"], [role="columnheader"]').evaluateAll((cells) =>
    cells.flatMap((cell) => {
      const edge = cell.getBoundingClientRect().right + 0.5;
      const texts = [cell, ...Array.from(cell.querySelectorAll('*'))]
        .flatMap((element) => Array.from(element.childNodes))
        .filter((node) => node.nodeType === Node.TEXT_NODE);
      return texts.flatMap((text) =>
        Array.from((text.textContent ?? '').matchAll(/\S+/g))
          .filter(({ 0: word }) => word.length <= 16)
          .map(({ 0: word, index }) => {
            const range = document.createRange();
            range.setStart(text, index);
            range.setEnd(text, index + word.length);
            const lines = Array.from(range.getClientRects());
            const rows = new Set(lines.map(({ top }) => Math.round(top)));
            return { word, whole: rows.size === 1 && lines.every(({ right }) => right <= edge) };
          }),
      );
    }),
  );

/** Each actor's role once the grid is scrolled to it. A device's line is one text, and the role its last run. */
const rolesOnScreen = (page: Page, width: number): Promise<{ role: string; lines: number; onScreen: boolean }[]> =>
  page.locator('[data-testid^="audit-log-actor-trail-"]').evaluateAll(
    (actors, edge) =>
      actors.map((actor) => {
        actor.scrollIntoView({ block: 'center', inline: 'start' });
        const range = document.createRange();
        range.selectNodeContents(actor.lastChild ?? actor);
        const rects = Array.from(range.getClientRects());
        return {
          role: range.toString().replace(/\s/g, ' '),
          lines: new Set(rects.map(({ top }) => Math.round(top))).size,
          onScreen: rects.every(({ left, right }) => left >= 0 && right <= edge),
        };
      }),
    width,
  );

for (const scale of [1, 2]) {
  test(`keeps the date and every ordinary word whole at 320 px, text ${String(scale)}x`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto(`/?view=audit-trail&fontScale=${String(scale)}`);
    await expect(page.locator('[data-testid^="audit-log-actor-action-trail-"]')).toHaveCount(3);
    await enlarge(page, scale);
    await testInfo.attach('trail', { body: await page.screenshot(), contentType: 'image/png' });

    const words = await shortWords(page);
    const read = words.map(({ word }) => word);
    expect(read).toEqual(expect.arrayContaining(['OWNER', 'MANAGER', 'FINANCIAL', 'extinguished']));
    expect(read.filter((word) => /^\d+\/\d+\/\d+/.test(word))).toHaveLength(3);
    expect(words.filter(({ whole }) => !whole)).toEqual([]);

    // Scrolling the grid brings each role on screen whole, on one line.
    expect(await rolesOnScreen(page, 320)).toEqual(
      ['· OWNER', '· MANAGER', '· FINANCIAL'].map((role) => ({ role, lines: 1, onScreen: true })),
    );
    await testInfo.attach('actor', { body: await page.screenshot(), contentType: 'image/png' });

    // What the reader scrolls sideways, inside the grid's own box.
    const gridScroll = await page.getByRole('grid').evaluate((grid) =>
      Array.from(grid.querySelectorAll('*'))
        .filter((box) => ['auto', 'scroll'].includes(getComputedStyle(box).overflowX))
        // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the test sets the width itself; the number is recorded, not judged.
        .reduce((most, box) => Math.max(most, box.scrollWidth - box.clientWidth), 0),
    );
    testInfo.annotations.push({ type: 'grid-scroll-px', description: String(gridScroll) });

    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the point: the grid may scroll in its box, never the page, at the width the test itself sets.
    const pageScroll = await page.locator('html').evaluate((root) => root.scrollWidth - root.clientWidth);
    expect(pageScroll).toBe(0);
  });
}
