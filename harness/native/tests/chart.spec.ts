import { expect, test, type Page } from '@playwright/test';

/**
 * The published native charts, against the numbers the web build painted for
 * the same rows in a card of the same width (358 px inside, 400 px high). A
 * scale, a curve or a bar that drifts from the web's fails here.
 */
const WEB = {
  curve:
    'M65,201.256C82.533,211.326,100.067,221.396,117.6,231.466C135.133,241.535,152.667,261.675,170.2,261.675C187.733,261.675,205.267,238.112,222.8,238.112C240.333,238.112,257.867,264.998,275.4,264.998C292.933,264.998,310.467,257.446,328,249.893',
  overBars:
    'M86.917,249.591C101.528,264.726,116.139,279.861,130.75,279.861C145.361,279.861,159.972,26.042,174.583,26.042C189.194,26.042,203.806,204.036,218.417,204.036C233.028,204.036,247.639,177.089,262.25,177.089C276.861,177.089,291.472,192.193,306.083,207.298',
  /** Left, top, right and bottom of all the bars of one series. */
  bars: [69.38, 201.26, 323.55, 322.09],
  stackedBars: [69.38, 25.03, 323.55, 274.51],
} as const;
const SALES = '#6366F1';
const REVENUE = '#8B5CF6';

async function openGallery(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('section-chart')).toBeVisible();
}

const numbers = (d: string): number[] => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

/** Every number of `drawn` within a tenth of a pixel of the web's. */
function expectSameCurve(drawn: string | null, web: string): void {
  const got = numbers(drawn ?? '');
  const wanted = numbers(web);
  expect(got).toHaveLength(wanted.length);
  wanted.forEach((value, at) => expect(Math.abs((got[at] ?? NaN) - value), `number ${at}`).toBeLessThan(0.1));
}

/** The box around every bar of one colour, in the plot's own pixels. */
async function barsBox(page: Page, chart: string, fill: string): Promise<number[]> {
  const boxes = await page.getByTestId(`${chart}-plot`).locator(`path[fill="${fill}"]`).evaluateAll((bars) =>
    bars.map((bar) => (bar as SVGPathElement).getBBox()).map(({ x, y, width, height }) => [x, y, x + width, y + height]),
  );
  const edge = (side: number, pick: (...values: number[]) => number): number => pick(...boxes.map((box) => box[side] ?? NaN));
  return [edge(0, Math.min), edge(1, Math.min), edge(2, Math.max), edge(3, Math.max)];
}

test.describe('the charts of the native build', () => {
  test('a line follows the web’s curve, over the web’s ticks', async ({ page }) => {
    await openGallery(page);
    const plot = page.getByTestId('chart-line-plot');
    expectSameCurve(await plot.locator(`path[stroke="${SALES}"][stroke-width="2"][fill="none"]`).first().getAttribute('d'), WEB.curve);
    for (const tick of ['0', '2500', '5000', '7500', '10000', 'Jan', 'Jun']) await expect(plot.getByText(tick, { exact: true })).toBeVisible();
    await expect(page.getByTestId('chart-line-legend')).toContainText('Revenue');
    await page.getByTestId('section-chart').screenshot({ path: 'test-results/chart.png' });
  });

  test('bars stand where the web puts them, alone and stacked', async ({ page }) => {
    await openGallery(page);
    const near = (box: number[], web: readonly number[]): void => web.forEach((value, side) => expect(box[side], `side ${side}`).toBeCloseTo(value, 1));
    near(await barsBox(page, 'chart-composed', SALES), WEB.bars);
    near(await barsBox(page, 'chart-stacked', REVENUE), WEB.stackedBars);
  });

  test('an area and a line over bars keep the web’s curves', async ({ page }) => {
    await openGallery(page);
    const area = page.getByTestId('chart-area-plot').locator(`path[stroke="${SALES}"][fill="none"]`).first();
    expectSameCurve(await area.getAttribute('d'), WEB.curve);
    const over = page.getByTestId('chart-composed-plot').locator(`path[stroke="${REVENUE}"][fill="none"]`).first();
    expectSameCurve(await over.getAttribute('d'), WEB.overBars);
  });

  test('a press on the plot gives back the row under it', async ({ page }) => {
    await openGallery(page);
    const press = page.getByTestId('chart-stacked-press');
    const box = await press.boundingBox();
    if (!box) throw new Error('the press area is not on the page');
    await press.click({ position: { x: box.width - 10, y: box.height / 2 } });
    await expect(page.getByTestId('chart-picked')).toHaveText('Jun');
  });

  test('a spec draws its series once, and reads its rows aloud', async ({ page }) => {
    await openGallery(page);
    await expect(page.getByTestId('chart-spec-title')).toHaveText('Vendas por dia');
    await expect(page.getByTestId('chart-spec').getByRole('img')).toHaveAttribute('aria-label', /Seg: Vendas 12; .*Qua: Vendas 30/);
  });
});
