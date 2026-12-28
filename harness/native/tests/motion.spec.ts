import { expect, test, type Locator, type Page } from '@playwright/test';

/** FUT-7864: `AnimatedIcon` and `Transition` through the PUBLISHED native build (react-native Animated). */

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (!box) throw new Error('not on the page');
  return box;
};

/** What the browser paints at the centre of `locator`: the glyph's svg, or a surface over it. */
const paintedAtCentre = (page: Page, locator: Locator) =>
  locator.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const top = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return top?.closest('svg') ? 'glyph' : (top?.getAttribute('data-testid') ?? top?.tagName ?? 'nothing');
  });

const openSection = async (page: Page, id: string, reduce: boolean) => {
  if (reduce) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const found = page.getByTestId(id);
  await found.scrollIntoViewIfNeeded();
  return found;
};

/** The ring's transform: the view that moves is the pressable's first child. */
const ringTransform = (icon: Locator) =>
  icon.evaluate((node) => (node.firstElementChild ? getComputedStyle(node.firstElementChild).transform : 'no ring'));

test.describe('AnimatedIcon (native build)', () => {
  test('each ring is as wide as its size, and its glyph is drawn over every surface', async ({ page }) => {
    const section = await openSection(page, 'section-animated-icon', true);
    expect((await boxOf(page.getByTestId('motion-icon-xs'))).width).toBeCloseTo(12, 0);
    expect((await boxOf(page.getByTestId('motion-icon-glow'))).width).toBeCloseTo(32, 0);
    expect((await boxOf(page.getByTestId('motion-icon-xl'))).width).toBeCloseTo(64, 0);
    for (const id of ['motion-icon-glow', 'motion-icon-metallic', 'motion-icon-gradient', 'motion-icon-glass']) {
      expect(await paintedAtCentre(page, page.getByTestId(id)), id).toBe('glyph');
    }
    await section.screenshot({ path: 'test-results/animated-icon-reduced.png' });
  });

  test('with motion on it keeps moving; asked for less motion it rests and drops the ripple', async ({ page }) => {
    await openSection(page, 'section-animated-icon', false);
    const spinning = page.getByTestId('motion-icon-gradient');
    const first = await ringTransform(spinning);
    await expect.poll(() => ringTransform(spinning)).not.toBe(first);
    await expect(page.getByTestId('motion-icon-glass').getByTestId('animated-icon-ripple')).toHaveCount(1);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await expect(page.getByTestId('motion-icon-glass').getByTestId('animated-icon-ripple')).toHaveCount(0);
    expect(await ringTransform(page.getByTestId('motion-icon-gradient'))).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
  });

  test('a pressable icon takes focus, answers Enter and a click, and reads its label', async ({ page }) => {
    await openSection(page, 'section-animated-icon', true);
    const icon = page.getByRole('button', { name: 'Atualizar pedidos' });
    await expect(icon).toHaveAttribute('tabindex', '0');
    await icon.click();
    await expect(page.getByTestId('motion-icon-presses')).toHaveText('Toques: 1');
    await icon.press('Enter');
    await expect(page.getByTestId('motion-icon-presses')).toHaveText('Toques: 2');
    await expect(page.getByRole('img', { name: 'Animated pulse icon' })).toBeVisible();
  });
});

test.describe('Transition (native build)', () => {
  for (const reduce of [false, true]) {
    test(`enters and leaves, nothing mounted while out${reduce ? ' (reduced motion)' : ''}`, async ({ page }) => {
      const section = await openSection(page, 'section-transition', reduce);
      await expect(section.getByTestId('transition-fade')).toHaveCount(0);
      await expect(section.getByTestId('transition-collapse')).toHaveCount(0);

      await page.getByTestId('transition-toggle').click();
      const fade = section.getByTestId('transition-fade');
      await expect(fade.getByText('Pedido enviado')).toBeVisible();
      await expect.poll(() => fade.evaluate((node) => Number(getComputedStyle(node).opacity))).toBe(1);
      await expect(section.getByTestId('transition-collapse').getByText(/comanda 42/)).toBeVisible();
      await section.screenshot({ path: `test-results/transition-in${reduce ? '-reduced' : ''}.png` });

      await page.getByTestId('transition-toggle').click();
      await expect(section.getByTestId('transition-fade')).toHaveCount(0);
      await expect(section.getByTestId('transition-collapse')).toHaveCount(0);
    });
  }

  test('a long pt-BR line wraps inside the collapse at 320, inside the window', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    const section = await openSection(page, 'section-transition', true);
    await page.getByTestId('transition-toggle').click();
    const line = section.getByTestId('transition-collapse').getByText(/comanda 42/);
    await expect(line).toBeVisible();
    const [text, frame] = [await boxOf(line), await boxOf(section)];
    expect(text.x + text.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
    expect(text.height).toBeGreaterThan(40);
    expect(frame.x + frame.width).toBeLessThanOrEqual(320);
  });
});
