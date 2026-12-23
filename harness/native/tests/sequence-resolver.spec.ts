import { expect, test, type Page } from '@playwright/test';

/**
 * The published native `SequenceResolver`, through Metro and react-native-web:
 * the bottom sheet on a phone and the centred dialog on a desktop, the intro,
 * the steps, "Ver todos", the end screen, Escape, and a backdrop that does
 * nothing. Shots land in test-results/ for the run gate.
 */
async function openResolver(page: Page, width: number, mode: 'light' | 'dark' = 'light'): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`/?view=overlays&mode=${mode}`);
  await expect(page.getByTestId('section-sequence-resolver')).toBeAttached();
  await page.getByTestId('sequence-open').click();
  await expect(page.getByRole('dialog', { name: '3 problemas a resolver' })).toBeVisible();
}

/** The words of `el` that run past its edges (an ellipsis or a clip cuts them). */
function cutWords(el: Element): string[] {
  const edge = el.getBoundingClientRect();
  const out: string[] = [];
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (const word of (node.textContent ?? '').matchAll(/\S+/g)) {
      const range = el.ownerDocument.createRange();
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      const r = range.getBoundingClientRect();
      if (r.right > edge.right + 0.5 || r.left < edge.left - 0.5) out.push(word[0]);
    }
  }
  return out;
}

test.describe('the native SequenceResolver', () => {
  for (const width of [320, 390]) {
    test(`is a flush bottom sheet with its handle at ${width}px, every control at least 44px high`, async ({ page }) => {
      await openResolver(page, width);
      await expect(page.getByTestId('sequence-handle')).toBeVisible();
      const paper = await page.getByTestId('sequence').boundingBox();
      expect(paper && Math.round(paper.x)).toBe(0);
      expect(paper && Math.round(paper.width)).toBe(width);
      expect(paper && Math.round(paper.y + paper.height)).toBe(800);
      for (const mode of ['light', 'dark'] as const) {
        if (mode === 'dark') await openResolver(page, width, 'dark');
        await page.screenshot({ path: `test-results/sequence-resolver--intro--${width}--${mode}.png` });
      }
      await page.getByTestId('sequence-start-all').click();
      await expect(page.getByRole('dialog', { name: 'Ana Beatriz Figueiredo de Albuquerque' })).toBeVisible();
      for (const id of ['sequence-primary', 'sequence-secondary', 'sequence-close']) {
        const box = await page.getByTestId(id).boundingBox();
        expect(box && box.height >= 44, id).toBe(true);
      }
      await page.screenshot({ path: `test-results/sequence-resolver--step--${width}--dark.png` });
    });
  }

  test('walks the run on a desktop: a centred dialog, Back, Ver todos and the end screen', async ({ page }) => {
    await openResolver(page, 1280);
    await expect(page.getByTestId('sequence-handle')).toHaveCount(0);
    const paper = await page.getByTestId('sequence').boundingBox();
    expect(paper && paper.x > 0 && paper.y > 0).toBe(true);
    await page.getByTestId('sequence-start-all').click();
    await expect(page.getByTestId('sequence-step-label')).toHaveText('Problema 1 de 3 · Atrasado');
    // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
    await expect(page.getByRole('heading', { name: 'Ana Beatriz Figueiredo de Albuquerque' })).toBeFocused();
    await page.getByTestId('sequence-primary').click();
    await expect(page.getByTestId('sequence-step-label')).toHaveText('Problema 2 de 3 · Avisou que não vai');
    await expect(page.getByRole('button', { name: 'Voltar ao problema anterior' })).toBeVisible();

    await page.getByTestId('sequence-see-all').click();
    await expect(page.getByRole('dialog', { name: '3 problemas a resolver' })).toBeVisible();
    await page.screenshot({ path: 'test-results/sequence-resolver--overview--1280--light.png' });
    await page.getByTestId('sequence-continue').click();
    await expect(page.getByRole('dialog', { name: 'Bruno' })).toBeVisible();

    await page.getByTestId('sequence-secondary').click();
    await page.getByTestId('sequence-primary').click();
    await expect(page.getByTestId('sequence-done')).toContainText('2 de 3 resolvidos');
    await page.getByTestId('sequence-done-confirm').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('sequence-closed')).toHaveText('Resolvidos: 2 de 3');
  });

  test('keeps the run on a backdrop click, and Escape closes it with where it stood', async ({ page }) => {
    await openResolver(page, 1280);
    await page.getByTestId('sequence-start-all').click();
    await page.getByTestId('sequence-primary').click();
    await page.mouse.click(10, 10);
    await expect(page.getByRole('dialog', { name: 'Bruno' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('sequence-closed')).toHaveText('Resolvidos: 1 de 3');
  });

  for (const width of [320, 390]) {
    test(`puts the step label whole on its own line under the bar on a phone (${width}px)`, async ({ page }) => {
      await openResolver(page, width);
      await page.getByTestId('sequence-start-all').click();
      await page.getByTestId('sequence-primary').click();
      const label = page.getByTestId('sequence-step-label');
      const bar = page.getByTestId('sequence-progress');
      await expect(label).toHaveText('Problema 2 de 3 · Avisou que não vai');
      // Both boxes are read inside the poll: the label moves under the bar after the header's first layout.
      await expect
        .poll(async () => {
          const [l, b] = await Promise.all([label.boundingBox(), bar.boundingBox()]);
          return l && b ? l.y - (b.y + b.height) : -1;
        })
        .toBeGreaterThanOrEqual(0);
      // Word by word, as the `cut` helper of SequenceResolver.header.test.stories.tsx: no word past the label's edges.
      await expect.poll(() => label.evaluate(cutWords)).toEqual([]);
      if (width === 320) await page.screenshot({ path: 'test-results/sequence-resolver--step--320--light.png' });
    });
  }
});
