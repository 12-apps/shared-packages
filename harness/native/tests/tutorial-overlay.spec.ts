import { expect, test, type Page } from '@playwright/test';

/**
 * The published native `TutorialOverlay`, rendered through react-native-web at
 * `?view=tutorial`: the card and the ring sit on the `TutorialTarget` a step
 * names, at 320 and 390 and after a resize, long pt-BR text wraps inside the
 * window, and the tour steps, skips and finishes.
 */
async function openTour(page: Page, width: number, mode = 'light'): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`/?view=tutorial&mode=${mode}`);
  await page.getByTestId('tour-open').click();
  await expect(page.getByRole('dialog', { name: 'Suas mesas' })).toBeVisible();
}

type Box = { x: number; y: number; width: number; height: number };

async function box(page: Page, testId: string): Promise<Box> {
  const found = await page.getByTestId(testId).first().boundingBox();
  if (!found) throw new Error(`${testId} has no box`);
  return found;
}

/** The ring is drawn 8px round its target, and the card stays inside the window. */
async function expectOnTarget(page: Page, target: string, width: number): Promise<void> {
  await expect(async () => {
    const ring = await box(page, 'tutorial-highlight');
    const aim = await box(page, target);
    expect(Math.abs(ring.x + 8 - aim.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(ring.y + 8 - aim.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(ring.width - 16 - aim.width)).toBeLessThanOrEqual(1);
    const card = await box(page, 'tutorial-step-0');
    expect(card.x).toBeGreaterThanOrEqual(0);
    expect(card.x + card.width).toBeLessThanOrEqual(width);
  }).toPass();
}

test.describe('the native TutorialOverlay', () => {
  // With less motion asked for the card does not float, so a click finds it standing still.
  test.use({ reducedMotion: 'reduce' });

  for (const width of [320, 390]) {
    test(`rings the first target and keeps the card inside ${width}px`, async ({ page }) => {
      await openTour(page, width);
      await expectOnTarget(page, 'tour-mesas', width);
      await expect(page.getByTestId('tutorial-progress')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    });
  }

  test('follows its target after a resize from 390 to 320', async ({ page }) => {
    await openTour(page, 390);
    await expectOnTarget(page, 'tour-mesas', 390);
    await page.setViewportSize({ width: 320, height: 800 });
    await expectOnTarget(page, 'tour-mesas', 320);
  });

  test('wraps a long pt-BR title inside 320 in dark, and steps back and on', async ({ page }) => {
    await openTour(page, 320, 'dark');
    await page.getByTestId('tutorial-next-button').click();
    const dialog = page.getByRole('dialog', { name: /Fechamento do caixa/ });
    await expect(dialog).toBeVisible();
    await expect(async () => {
      const card = await box(page, 'tutorial-step-1');
      expect(card.x + card.width).toBeLessThanOrEqual(320);
      const title = await box(page, 'tutorial-step-title');
      expect(title.height).toBeGreaterThan(40);
    }).toPass();
    await page.getByTestId('tutorial-prev-button').click();
    await expect(page.getByRole('dialog', { name: 'Suas mesas' })).toBeVisible();
  });

  test('finishes on the last step and reports it', async ({ page }) => {
    await openTour(page, 390);
    await page.getByTestId('tutorial-next-button').click();
    await page.getByTestId('tutorial-next-button').click();
    await expect(page.getByRole('dialog', { name: 'Vender' })).toBeVisible();
    await page.getByTestId('tutorial-finish-button').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('tour-ended')).toHaveText('Tour: concluído');
  });

  test('skips from its button and from Escape', async ({ page }) => {
    await openTour(page, 390);
    await page.getByTestId('tutorial-skip-button').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('tour-ended')).toHaveText('Tour: pulado');

    await page.getByTestId('tour-open').click();
    await expect(page.getByRole('dialog', { name: 'Suas mesas' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});
