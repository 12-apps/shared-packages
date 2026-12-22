import { expect, test, type Locator, type Page } from '@playwright/test';

/** WHERE THE PACKED NATIVE BUILD PUTS A REQUEST'S PHASES, in the boxes a browser painted. */

interface Painted {
  x: number;
  y: number;
  width: number;
  height: number;
}

const boxOf = async (locator: Locator): Promise<Painted> => {
  const box = await locator.boundingBox();
  if (!box) throw new Error('not on the page');
  return box;
};

/** The diagram once its bars stand at their places: they slide in, or grow, before that. */
const openDiagram = async (page: Page, variant: string): Promise<Locator> => {
  await page.goto('/');
  const diagram = page.getByTestId(`timing-${variant}`);
  await diagram.scrollIntoViewIfNeeded();
  const response = diagram.getByTestId('timing-segment-response');
  await expect
    .poll(async () => {
      const [bar, frame] = [await boxOf(response), await boxOf(diagram)];
      return Math.round(frame.x + frame.width - bar.x - bar.width);
    })
    .toBe(FRAME_EDGE);
  return diagram;
};

/** `TIMING_DIAGRAM_METRICS.frame`: three spacing units and the border. */
const FRAME_EDGE = 25;

test.describe('TimingDiagram (native build)', () => {
  test('waterfall starts each bar where the one before ended, over its axis', async ({ page }) => {
    const region = await openDiagram(page, 'waterfall');
    const dns = await boxOf(region.getByTestId('timing-segment-dns'));
    const ssl = await boxOf(region.getByTestId('timing-segment-ssl'));
    const response = await boxOf(region.getByTestId('timing-segment-response'));
    const axis = await boxOf(region.getByTestId('timing-axis'));
    expect(ssl.x).toBeCloseTo(dns.x + dns.width, 0);
    expect(ssl.width / dns.width).toBeCloseTo(75 / 45, 1);
    expect(axis.y).toBeGreaterThanOrEqual(response.y + response.height);
    await region.screenshot({ path: 'test-results/timing-waterfall.png' });
  });

  test('horizontal draws 45 ms and 380 ms in their own ratio', async ({ page }) => {
    const region = await openDiagram(page, 'horizontal');
    const dns = await boxOf(region.getByTestId('timing-bar-dns'));
    const response = await boxOf(region.getByTestId('timing-bar-response'));
    expect(Math.abs(response.width / dns.width - 380 / 45)).toBeLessThan(0.1);
    await region.screenshot({ path: 'test-results/timing-horizontal.png' });
  });

  test('a phase of 0 is absent, a tiny one is seen, and a press gives its time', async ({ page }) => {
    const region = await openDiagram(page, 'stacked');
    await expect(region.getByTestId('timing-segment-connect')).toHaveCount(0);
    expect((await boxOf(region.getByTestId('timing-segment-request'))).width).toBeCloseTo(4, 0);
    await region.getByRole('button', { name: 'Requisição: 0.4ms' }).click();
    await expect(region.getByTestId('timing-tooltip')).toHaveText('Requisição: 0.4ms');
    await region.screenshot({ path: 'test-results/timing-stacked.png' });
  });

  test('stacked with no phase keeps its axis under the empty bar', async ({ page }) => {
    await page.goto('/');
    const region = page.getByTestId('timing-stacked-empty');
    await region.scrollIntoViewIfNeeded();
    const bar = await boxOf(region.getByTestId('timing-stack').locator('> *').first());
    expect(bar.height).toBe(40);
    for (const words of ['0ms', 'Total: 0ms']) {
      const mark = await boxOf(region.getByText(words, { exact: true }));
      expect(mark.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    }
    await region.screenshot({ path: 'test-results/timing-stacked-empty.png' });
  });
});
