import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * WHAT THE BROWSER PAINTED, IN NUMBERS — the data-display batch.
 *
 * Same claim as `gallery.spec.ts`: these read computed styles off the
 * react-native-web render of the PUBLISHED native build and compare them with
 * the very tables the web MUI build reads (`Chip.metrics.ts`,
 * `Avatar.metrics.ts`, `Badge.metrics.ts`, `Progress.metrics.ts`,
 * `Skeleton.metrics.ts`, `HeatMap.metrics.ts`, `StatCard.metrics.ts`). A number that drifts on one renderer fails here.
 */

/** `chipMuiSize`: MUI gives a chip two heights, so xs/sm are small and md up are medium. */
const CHIP_HEIGHTS = { xs: 24, sm: 24, md: 32, lg: 32, xl: 32 } as const;

const AVATAR_SIZES = {
  xs: { box: 24, fontSize: 12 },
  sm: { box: 32, fontSize: 14 },
  md: { box: 40, fontSize: 16 },
  lg: { box: 48, fontSize: 18 },
  xl: { box: 64, fontSize: 24 },
  xxl: { box: 80, fontSize: 32 },
} as const;

const BADGE_SIZES = {
  xs: { minWidth: 14, height: 14, fontSize: 8 },
  sm: { minWidth: 16, height: 16, fontSize: 10 },
  md: { minWidth: 20, height: 20, fontSize: 12 },
  lg: { minWidth: 24, height: 24, fontSize: 14 },
  xl: { minWidth: 28, height: 28, fontSize: 16 },
} as const;

const PROGRESS_HEIGHTS = { xs: 2, sm: 4, md: 6, lg: 8, xl: 10 } as const;

const px = async (locator: Locator, property: string): Promise<number> =>
  Number.parseFloat(await locator.evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), property));

const boxHeight = async (locator: Locator): Promise<number> => {
  const box = await locator.boundingBox();
  return box?.height ?? -1;
};

/** How wide the words themselves are drawn, which a box that clips them would not say. */
const textWidth = (locator: Locator): Promise<number> =>
  locator.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el.querySelector('[dir="auto"]') ?? el);
    return range.getBoundingClientRect().width;
  });

async function openGallery(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('gallery')).toBeVisible();
}

test.describe('the data-display components of the native build', () => {
  test('renders every data section', async ({ page }) => {
    await openGallery(page);
    for (const section of ['section-chip', 'section-avatar', 'section-badge', 'section-progress', 'section-skeleton', 'section-lazy-image']) {
      await expect(page.getByTestId(section)).toBeVisible();
    }
    await page.getByTestId('section-chip').screenshot({ path: 'test-results/data-chip.png' });
    await page.getByTestId('section-avatar').screenshot({ path: 'test-results/data-avatar.png' });
    await page.getByTestId('section-badge').screenshot({ path: 'test-results/data-badge.png' });
    await page.getByTestId('section-progress').screenshot({ path: 'test-results/data-progress.png' });
    await page.getByTestId('section-skeleton').screenshot({ path: 'test-results/data-skeleton.png' });
  });

  test('LazyImage sizes its picture and names a fallback that cannot be read', async ({ page }) => {
    await openGallery(page);
    const box = async (id: string) => {
      const { width, height } = (await page.getByTestId(id).boundingBox()) ?? { width: 0, height: 0 };
      return [width, height];
    };
    await expect.poll(() => box('lazy-sized')).toEqual([120, 80]);
    await expect.poll(() => box('lazy-width-only')).toEqual([100, 50]);
    await expect(page.getByTestId('lazy-sized-img')).toHaveAttribute('aria-label', 'Foto do prato');
    await expect(page.getByTestId('lazy-broken-fallback')).toContainText('Sem foto');
    await page.getByTestId('section-lazy-image').screenshot({ path: 'test-results/data-lazy-image.png' });
  });

  test('Chip takes MUI’s two heights across the five-stop scale', async ({ page }) => {
    await openGallery(page);
    for (const [size, height] of Object.entries(CHIP_HEIGHTS)) {
      expect(await boxHeight(page.getByTestId(`chip-size-${size}`)), size).toBe(height);
    }
    // The outlined variant draws a 1px border and keeps the same box.
    await expect(page.getByTestId('chip-outlined-primary')).toHaveCSS('border-top-width', '1px');
    expect(await boxHeight(page.getByTestId('chip-outlined-primary'))).toBe(32);
  });

  test('Chip answers a press only when it is not disabled', async ({ page }) => {
    await openGallery(page);
    const counter = page.getByTestId('button-counter-value');
    const before = await counter.textContent();
    await page.getByTestId('chip-disabled').click({ force: true });
    await expect(counter).toHaveText(before ?? '');
    await page.getByTestId('chip-selectable').click();
    await expect(page.getByTestId('chip-selectable')).toContainText('Selecionado');
    await expect(counter).not.toHaveText(before ?? '');
  });

  test('Avatar boxes and types every stop, xxl included', async ({ page }) => {
    await openGallery(page);
    for (const [size, metrics] of Object.entries(AVATAR_SIZES)) {
      const avatar = page.getByTestId(`avatar-size-${size}`);
      const box = await avatar.boundingBox();
      expect(box?.width, size).toBe(metrics.box);
      expect(box?.height, size).toBe(metrics.box);
    }
    // Square is unrounded, circle is a half-box radius.
    expect(await px(page.getByTestId('avatar-square'), 'border-top-left-radius')).toBe(0);
    expect(await px(page.getByTestId('avatar-circle'), 'border-top-left-radius')).toBe(20);
    await expect(page.getByTestId('avatar-bordered')).toHaveCSS('border-top-width', '2px');
  });

  test('Badge sizes its pill from the shared table and clamps the count', async ({ page }) => {
    await openGallery(page);
    const contentFont = async (testId: string): Promise<number> =>
      page.getByTestId(testId).evaluate((el) =>
        Number.parseFloat(getComputedStyle(el.firstElementChild ?? el).fontSize),
      );
    for (const [size, metrics] of Object.entries(BADGE_SIZES)) {
      const pill = page.getByTestId(`badge-size-${size}-content-wrapper`);
      expect(await px(pill, 'min-width'), size).toBe(metrics.minWidth);
      expect(await px(pill, 'height'), size).toBe(metrics.height);
      // The slot is a View; the digits are the Text inside it, which is where
      // react-native-web writes the font (a View does not cascade one).
      expect(await contentFont(`badge-size-${size}-content`), size).toBe(metrics.fontSize);
    }
    await expect(page.getByTestId('badge-max-content')).toHaveText('99+');
    await expect(page.getByTestId('badge-zero-hidden-content-wrapper')).toBeHidden();
    await expect(page.getByTestId('badge-zero-shown-content')).toHaveText('0');
    await expect(page.getByTestId('badge-invisible-content-wrapper')).toBeHidden();
  });

  test('Progress draws each size’s bar height and reports its value', async ({ page }) => {
    await openGallery(page);
    for (const [size, height] of Object.entries(PROGRESS_HEIGHTS)) {
      expect(await boxHeight(page.getByTestId(`progress-size-${size}-linear`)), size).toBe(height);
    }
    await expect(page.getByTestId('progress-labelled-label')).toHaveText('35%');
    await expect(page.getByTestId('progress-custom-label-label')).toHaveText('Enviando…');
    // A determinate bar reports where it is; an indeterminate one reports nothing.
    const bar = page.getByTestId('progress-labelled-linear');
    await expect(bar).toHaveRole('progressbar');
    await expect(bar).toHaveAttribute('aria-valuenow', '35');
    await expect(bar).toHaveAttribute('aria-valuemax', '100');
    await expect(page.getByTestId('progress-indeterminate-linear')).not.toHaveAttribute('aria-valuenow', /.*/);
  });

  test('Skeleton takes each variant’s default box and repeats on count', async ({ page }) => {
    await openGallery(page);
    const circular = page.getByTestId('skeleton-variant-circular');
    const box = await circular.boundingBox();
    expect(box?.width).toBe(40);
    expect(box?.height).toBe(40);
    expect(await boxHeight(page.getByTestId('skeleton-variant-rectangular'))).toBe(40);
    expect(await px(page.getByTestId('skeleton-radius'), 'border-top-left-radius')).toBe(12);
    // `count` repeats the shape; the ids are suffixed by index.
    for (const index of [0, 1, 2]) {
      await expect(page.getByTestId(`skeleton-counted-${index}`)).toBeVisible();
    }
    await expect(page.getByTestId('skeleton-counted-3')).toHaveCount(0);
  });
});

/** `HeatMap.metrics.ts` and `StatCard.metrics.ts`: the numbers both renderers read. */
const HEAT_MAP = { cellHeight: 30, transposedCellHeight: 28, radius: 4 } as const;
const STAT_CARD = { padding: 16, valueSkeleton: 28, deltaSkeleton: 16 } as const;

test.describe('the figures of the native build', () => {
  test('renders the HeatMap and StatCard sections', async ({ page }) => {
    await openGallery(page);
    await expect(page.getByTestId('section-heat-map')).toBeVisible();
    await expect(page.getByTestId('section-stat-card')).toBeVisible();
    await page.getByTestId('section-heat-map').screenshot({ path: 'test-results/data-heat-map.png' });
    await page.getByTestId('section-stat-card').screenshot({ path: 'test-results/data-stat-card.png' });
  });

  test('HeatMap tints each side and names every cell by its place and figure', async ({ page }) => {
    await openGallery(page);
    const cell = (place: string): Locator => page.getByTestId(`heat-map-basic-cell-${place}`);
    const tones = {
      'mon-8': 'below-strong',
      'mon-9': 'below',
      'mon-10': 'above',
      'mon-11': 'above-strong',
      'tue-8': 'empty',
      'tue-9': 'empty',
      'wed-11': 'blank',
    };
    for (const [place, tone] of Object.entries(tones)) {
      await expect(cell(place), place).toHaveAttribute('data-tone', tone);
    }
    await expect(page.getByRole('table', { name: 'Custo por dia e hora' })).toBeVisible();
    await expect(cell('mon-9')).toHaveAttribute('aria-label', 'Seg, 9h, 48%');
    await expect(cell('mon-10')).toHaveAttribute('aria-label', 'Seg, 10h, 55% acima da meta');
    await expect(cell('tue-8')).toHaveAttribute('aria-label', 'Ter, 8h, — sem venda na hora');
    await expect(cell('tue-9')).toHaveAttribute('aria-label', 'Ter, 9h, — sem custo na hora');
    expect(await boxHeight(cell('mon-8'))).toBe(HEAT_MAP.cellHeight);
    expect(await px(cell('mon-8'), 'border-top-left-radius')).toBe(HEAT_MAP.radius);
    const grounds = await Promise.all(
      ['mon-8', 'mon-9', 'mon-10', 'mon-11'].map((place) =>
        cell(place).evaluate((el) => getComputedStyle(el).backgroundColor),
      ),
    );
    expect(new Set(grounds).size).toBe(4);
    await expect(page.getByTestId('heat-map-basic-legend')).toContainText('sem custo na hora');
  });

  test('HeatMap turns a day of hours round at a phone’s width, and keeps every column inside it', async ({ page }) => {
    await openGallery(page);
    await expect(page.getByTestId('heat-map-basic')).toHaveAttribute('data-transposed', 'false');
    const day = page.getByTestId('heat-map-day');
    await expect(day).toHaveAttribute('data-transposed', 'true');
    expect(await boxHeight(page.getByTestId('heat-map-day-cell-mon-23'))).toBe(HEAT_MAP.transposedCellHeight);
    await expect(page.getByTestId('heat-map-day-legend')).toHaveCount(0);
    for (const grid of ['heat-map-day-cell-mon-23', 'heat-map-basic-cell-mon-11']) {
      const [cell, section] = await Promise.all([
        page.getByTestId(grid).boundingBox(),
        page.getByTestId('section-heat-map').boundingBox(),
      ]);
      if (!cell || !section) throw new Error(`${grid} is not on the page`);
      expect(cell.x + cell.width, grid).toBeLessThanOrEqual(section.x + section.width);
    }
  });

  test('StatCard is a group named by its label, with its delta, icon and hint', async ({ page }) => {
    await openGallery(page);
    const card = page.getByRole('group', { name: 'Receita' });
    await expect(card).toHaveAttribute('data-testid', 'stat-card-full');
    expect(await px(card, 'padding-top')).toBe(STAT_CARD.padding);
    await expect(page.getByTestId('stat-card-full-value')).toHaveText('R$ 12.480,00');
    await expect(page.getByTestId('stat-card-full-hint')).toHaveText('Últimos 30 dias');
    await expect(page.getByTestId('stat-card-full-delta')).toHaveAttribute('data-tone', 'positive');
    await expect(page.getByTestId('stat-card-text-icon-delta')).toHaveAttribute('data-tone', 'negative');
    await expect(page.getByLabel('Alta de 12% em relação a ontem')).toHaveText('+12%');
    await expect(page.getByTestId('stat-card-text-icon-value')).toHaveText('0');
  });

  test('StatCard sets a text icon in a Text, in the label’s ink', async ({ page }) => {
    await openGallery(page);
    const slot = page.getByTestId('stat-card-text-icon-icon');
    await expect(slot).toHaveText('★');
    // A string directly in a View is what React Native throws on.
    expect(
      await slot.evaluate((el) => Array.from(el.childNodes).filter((node) => node.nodeType === Node.TEXT_NODE).length),
    ).toBe(0);
    const ink = await page.getByTestId('stat-card-text-icon-label').evaluate((el) => getComputedStyle(el).color);
    await expect(slot.locator('> *')).toHaveCSS('color', ink);
  });

  test('StatCard loads in place and wraps a long value whole', async ({ page }) => {
    await openGallery(page);
    await expect(page.getByTestId('stat-card-loading')).toHaveAttribute('aria-busy', 'true');
    await expect(page.getByTestId('stat-card-loading-label')).toHaveText('Ticket médio');
    await expect(page.getByTestId('stat-card-loading-value')).toHaveCount(0);
    expect(await boxHeight(page.getByTestId('stat-card-loading-value-skeleton'))).toBe(STAT_CARD.valueSkeleton);
    expect(await boxHeight(page.getByTestId('stat-card-loading-delta-skeleton'))).toBe(STAT_CARD.deltaSkeleton);
    const value = page.getByTestId('stat-card-narrow-value');
    await expect(value).toHaveText('R$ 1.234.567.890,00');
    const [text, box] = await Promise.all([textWidth(value), value.boundingBox()]);
    expect(text).toBeGreaterThan(0);
    expect(text).toBeLessThanOrEqual(box?.width ?? 0);
    // One line of `h6` is 32px: the value took two.
    expect(await boxHeight(value)).toBeGreaterThan(32);
  });
});
