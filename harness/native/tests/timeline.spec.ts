import { expect, test, type Locator, type Page } from '@playwright/test';

/** WHERE THE PACKED NATIVE BUILD PUTS THE ENTRIES OF A TIMELINE, in the boxes a browser painted. */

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

/** One timeline of the section, with nothing sliding in or breathing. */
const openTimeline = async (page: Page, name: string): Promise<Locator> => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const timeline = page.getByTestId(`timeline-${name}`);
  await timeline.scrollIntoViewIfNeeded();
  await expect(timeline.getByRole('article')).toHaveCount(3);
  return timeline;
};

/** The entry that carries this title: its dot, its line and its card. */
const entryOf = (timeline: Locator, title: string): Locator => timeline.getByTestId('timeline-item-container').filter({ hasText: title });

test.describe('Timeline (native build)', () => {
  test('the line runs from each dot to the next one', async ({ page }) => {
    const rail = await openTimeline(page, 'rail');
    const placed = entryOf(rail, 'Pedido recebido');
    const line = await boxOf(placed.getByTestId('timeline-connector'));
    const first = await boxOf(placed.getByTestId('timeline-dot'));
    const second = await boxOf(entryOf(rail, 'Pedido separado').getByTestId('timeline-dot'));
    expect(line.y).toBeCloseTo(first.y + first.height, 0);
    expect(line.y + line.height).toBeCloseTo(second.y, 0);
    expect(line.x + line.width / 2).toBeCloseTo(first.x + first.width / 2, 0);
    await rail.screenshot({ path: 'test-results/timeline-rail.png' });
  });

  test('the toggle opens one entry, whose action answers without pressing the card', async ({ page }) => {
    const rail = await openTimeline(page, 'rail');
    const words = rail.getByText('Recebemos o seu pedido e já avisamos a loja');
    await expect(words).toBeHidden();
    await entryOf(rail, 'Pedido recebido').getByRole('button', { name: 'Mostrar detalhes do item' }).click();
    await expect(words).toBeVisible();
    await expect(page.getByText('Timeline: Nada tocado')).toBeVisible();
    const action = rail.getByRole('button', { name: 'Acompanhar o encaminhamento do comprovante' });
    const [button, card] = [await boxOf(action), await boxOf(entryOf(rail, 'Pedido recebido').getByTestId('timeline-card'))];
    expect(button.x + button.width).toBeLessThan(card.x + card.width);
    await action.click();
    await expect(page.getByText('Timeline: Ação: pedido')).toBeVisible();
    await rail.screenshot({ path: 'test-results/timeline-open.png' });
    await rail.getByText('Saiu para entrega').click();
    await expect(page.getByText('Timeline: Saiu para entrega')).toBeVisible();
  });

  test('alternating puts the second dot past its card', async ({ page }) => {
    const alternating = await openTimeline(page, 'alternating');
    const packed = entryOf(alternating, 'Pedido separado');
    const dot = await boxOf(packed.getByTestId('timeline-dot'));
    const card = await boxOf(packed.getByTestId('timeline-card'));
    expect(dot.x).toBeGreaterThan(card.x + card.width);
    await alternating.screenshot({ path: 'test-results/timeline-alternating.png' });
    await (await openTimeline(page, 'compact')).screenshot({ path: 'test-results/timeline-compact.png' });
  });

  test('horizontal keeps 280 px an entry, and opening one moves no card sideways', async ({ page }) => {
    const row = await openTimeline(page, 'horizontal');
    const placed = entryOf(row, 'Pedido recebido');
    const card = placed.getByTestId('timeline-card');
    const next = await boxOf(entryOf(row, 'Pedido separado').getByTestId('timeline-card'));
    expect(next.x - (await boxOf(card)).x).toBeGreaterThanOrEqual(296);
    const before = await boxOf(card);
    await placed.getByRole('button', { name: 'Mostrar detalhes do item' }).click();
    await expect(row.getByText('Recebemos o seu pedido e já avisamos a loja')).toBeVisible();
    const after = await boxOf(card);
    expect([after.x, after.width]).toEqual([before.x, before.width]);
    expect(after.height).toBeGreaterThan(before.height);
    await row.screenshot({ path: 'test-results/timeline-horizontal.png' });
  });
});
