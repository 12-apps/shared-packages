import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * The published native pie, radar and scatter, against the numbers the web
 * build painted for the same rows in a card of the same width (326 px inside,
 * 400 px high), and the tooltip a press opens.
 */
const WEB = {
  /** Each slice: its two arcs and the centre it closes at. */
  slices: [
    [296.33, 186.05, 133.33, 133.33, 0, 0, 0, 55.13, 107.68, 163, 186.05],
    [55.13, 107.68, 133.33, 133.33, 0, 0, 0, 121.8, 312.85, 163, 186.05],
    [121.8, 312.85, 133.33, 133.33, 0, 0, 0, 270.87, 264.42, 163, 186.05],
    [270.87, 264.42, 133.33, 133.33, 0, 0, 0, 296.33, 186.05, 163, 186.05],
  ],
  shapes: [
    [163, 155.84, 191.68, 183.44, 182.12, 211.04, 163, 230.69, 144.93, 210.43, 140.15, 186.81],
    [163, 173.5, 176.37, 192.28, 256.7, 254.1, 163, 243.14, 117.11, 226.5, 126.67, 179.02],
  ],
  dots: [
    [98, 20],
    [134, 95.52],
    [170, 171.05],
    [206, 112.14],
    [242, 179.35],
    [278, 141.59],
  ],
} as const;
const SALES = '#6366F1';
const REVENUE = '#8B5CF6';

async function openGallery(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('section-chart-round')).toBeVisible();
}

const numbers = (d: string | null): number[] => ((d ?? '').match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

function expectClose(got: readonly number[], wanted: readonly number[], what: string): void {
  expect(got.length, `${what}: how many numbers`).toBeGreaterThanOrEqual(wanted.length);
  wanted.forEach((value, at) => expect(Math.abs((got[at] ?? NaN) - value), `${what}, number ${at}`).toBeLessThan(0.1));
}

const boxOf = async (locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> => {
  const box = await locator.boundingBox();
  if (!box) throw new Error('it is not on the page');
  return box;
};

/** A press at a place of a chart's own drawing. */
async function pressAt(page: Page, chart: string, x: number, y: number): Promise<void> {
  const surface = page.getByTestId(`${chart}-plot`);
  await surface.scrollIntoViewIfNeeded();
  const box = await boxOf(surface);
  await page.mouse.click(box.x + x, box.y + y);
}

test.describe('the round charts of the native build', () => {
  test('a pie’s slices are the web’s', async ({ page }) => {
    await openGallery(page);
    const plot = page.getByTestId('chart-pie-plot');
    const drawn = await plot.locator('path[fill-rule="evenodd"]').evaluateAll((slices) => slices.map((slice) => slice.getAttribute('d')));
    expect(drawn).toHaveLength(WEB.slices.length);
    WEB.slices.forEach((slice, at) => expectClose(numbers(drawn[at] ?? null), slice, `slice ${at}`));
    await page.getByTestId('chart-pie').screenshot({ path: 'test-results/chart-pie.png' });
  });

  test('a radar’s shapes are the web’s, one a series', async ({ page }) => {
    await openGallery(page);
    const plot = page.getByTestId('chart-radar-plot');
    expectClose(numbers(await plot.locator(`path[fill="${SALES}"]`).getAttribute('d')), WEB.shapes[0], 'sales');
    expectClose(numbers(await plot.locator(`path[fill="${REVENUE}"]`).getAttribute('d')), WEB.shapes[1], 'revenue');
    await page.getByTestId('chart-radar').screenshot({ path: 'test-results/chart-radar.png' });
  });

  test('a scatter’s dots stand where the web puts them', async ({ page }) => {
    await openGallery(page);
    const dots = await page
      .getByTestId('chart-scatter-plot')
      .locator(`path[fill="${SALES}"]`)
      .evaluate((mark) => {
        const all = mark.getAttribute('d') ?? '';
        return all.split(/(?=M)/).map((d) => {
          const one = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          one.setAttribute('d', d);
          mark.parentNode?.appendChild(one);
          const { x, y, width, height } = one.getBBox();
          one.remove();
          return [x + width / 2, y + height / 2];
        });
      });
    expect(dots).toHaveLength(WEB.dots.length);
    WEB.dots.forEach((dot, at) => expectClose(dots[at] ?? [], dot, `dot ${at}`));
    await page.getByTestId('chart-scatter').screenshot({ path: 'test-results/chart-scatter.png' });
  });

  test('no frame shows a drawing that then moves', async ({ page }) => {
    await page.addInitScript(() => {
      const seen: Record<string, string[]> = { 'chart-pie': [], 'chart-radar': [], 'chart-scatter': [], 'chart-donut': [] };
      Object.assign(window, { chartDrawings: seen });
      new MutationObserver(() => {
        for (const [chart, drawings] of Object.entries(seen)) {
          const plot = document.querySelector(`[data-testid="${chart}-plot"]`);
          if (!plot || getComputedStyle(plot).opacity === '0') continue;
          const centre = Array.from(plot.querySelectorAll(`[data-testid="${chart}-centre"] > *`), (line) => getComputedStyle(line).fontSize);
          const drawing = [...Array.from(plot.querySelectorAll('path'), (mark) => mark.getAttribute('d')), ...centre].join(' ');
          if (!drawings.includes(drawing)) drawings.push(drawing);
        }
      }).observe(document, { subtree: true, childList: true, attributes: true });
    });
    await openGallery(page);
    await expect(page.getByTestId('chart-donut-centre')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const drawings = (): Promise<number[]> =>
      page.evaluate(() => Object.values((window as unknown as { chartDrawings: Record<string, string[]> }).chartDrawings).map((seen) => seen.length));
    await expect.poll(drawings).toEqual([1, 1, 1, 1]);
  });

  test('a press on a slice shows its value and gives back its row; the same press closes it', async ({ page }) => {
    await openGallery(page);
    const tooltip = page.getByTestId('chart-pie-tooltip');
    await pressAt(page, 'chart-pie', 220, 140);
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText('Desktop');
    await expect(tooltip).toContainText('400');
    await expect(page.getByTestId('chart-round-picked')).toHaveText('Desktop');
    await pressAt(page, 'chart-pie', 220, 140);
    await expect(tooltip).toHaveCount(0);
  });

  test('a press on a spoke or on a dot shows the row in the words of the chart’s name', async ({ page }) => {
    await openGallery(page);
    await pressAt(page, 'chart-radar', 163, 150);
    for (const words of ['Jan', 'Sales', '4000', 'Revenue', '2400']) await expect(page.getByTestId('chart-radar-tooltip')).toContainText(words);
    await pressAt(page, 'chart-scatter', 170, 171);
    for (const words of ['Mar', 'Sales', '2000']) await expect(page.getByTestId('chart-scatter-tooltip')).toContainText(words);
    await expect(page.getByTestId('chart-scatter-cursor')).toBeVisible();
  });

  test('a narrow donut keeps its centre in the hole and its tooltip on the card', async ({ page }) => {
    // Still from the first frame: the slices grow in otherwise, and are measured on the way.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openGallery(page);
    const plot = page.getByTestId('chart-donut-plot');
    const ring = await plot.locator('path[fill-rule="evenodd"]').evaluateAll((slices) => {
      const boxes = slices.map((slice) => slice.getBoundingClientRect());
      return { left: Math.min(...boxes.map(({ left }) => left)), right: Math.max(...boxes.map(({ right }) => right)), top: Math.min(...boxes.map(({ top }) => top)) };
    });
    const total = page.getByTestId('chart-donut-centre').getByText('R$ 1.656,40', { exact: true });
    const said = await total.evaluate((el) => {
      const words = document.createRange();
      words.selectNodeContents(el);
      return { needed: words.getBoundingClientRect().width, has: el.getBoundingClientRect().width };
    });
    expect(said.needed).toBeLessThanOrEqual(said.has + 0.5);
    const sizes = (): Promise<string[]> =>
      page.getByTestId('chart-donut-centre').locator('> *').evaluateAll((lines) => lines.map((line) => getComputedStyle(line).fontSize));
    const before = await sizes();
    expect(before).toHaveLength(2);
    const centre = await boxOf(total);
    expect(centre.x).toBeGreaterThan(ring.left);
    expect(centre.x + centre.width).toBeLessThan(ring.right);

    const box = await boxOf(plot);
    await pressAt(page, 'chart-donut', (ring.left + ring.right) / 2 - box.x, ring.top - box.y + 6);
    const tooltip = page.getByTestId('chart-donut-tooltip');
    await expect(tooltip).toContainText('Cartão de crédito parcelado');
    expect(await sizes()).toEqual(before);
    const card = await boxOf(page.getByTestId('chart-donut'));
    const shown = await boxOf(tooltip);
    expect(shown.x).toBeGreaterThanOrEqual(card.x);
    expect(shown.x + shown.width).toBeLessThanOrEqual(card.x + card.width);
    await page.getByTestId('chart-donut').screenshot({ path: 'test-results/chart-donut.png' });
  });
});
