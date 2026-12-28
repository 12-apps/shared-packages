import { describe, expect, it } from 'vitest';

import { COUNTER_SCRIM_ALPHA } from './Carousel.metrics';
import { arrowPaint, indicatorGround, markPaint, PHOTO_SCRIM, thumbnailPaint, type MarkPaintArgs } from './Carousel.paint.native';
import { decomposeColor } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

/** Red, green and blue of `layers` as the eye sees them, the first at the bottom. */
const seen = (layers: string[]): number[] =>
  layers
    .filter((layer) => layer !== 'transparent')
    .reduce<number[]>((under, layer) => {
      const { values } = decomposeColor(layer);
      const opacity = values[3] ?? 1;
      return under.map((channel, index) => channel * (1 - opacity) + values[index]! * opacity);
    }, [0, 0, 0]);

const luminance = (rgb: number[]): number => {
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

/** The WCAG ratio, unrounded, of `ink` over the grounds under it, the lowest first. */
const ratio = (ink: string, ...grounds: string[]): number => {
  const lights = [luminance(seen([...grounds, ink])), luminance(seen(grounds))];
  return (Math.max(...lights) + 0.05) / (Math.min(...lights) + 0.05);
};

const TEXT = 4.5;
const MARK = 3;
const PHOTOS = ['#ffffff', '#808080', '#000000'] as const;
const COLOURS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const CASES = (['light', 'dark'] as const).flatMap((mode) => COLOURS.map((color) => ({ mode, color })));

describe.each(CASES)('what the native Carousel paints reads, $mode $color', ({ mode, color }) => {
  const theme = createUiTheme({ mode });
  const page = theme.palette.background.default;
  /** Every stack a row of `variant` is drawn on: the page, and its chip over any photo. */
  const places = (variant: MarkPaintArgs['variant']) => [
    { onPhoto: false, grounds: [page] },
    ...PHOTOS.map((photo) => ({ onPhoto: true, grounds: [photo, indicatorGround(theme, variant)] })),
  ];

  it.each([true, false])('the numbers, active %s', (isActive) => {
    for (const { onPhoto, grounds } of places('numbers')) {
      const paint = markPaint(theme, { variant: 'numbers', color, onPhoto, isActive });
      expect(ratio(paint.ink, ...grounds, paint.fill)).toBeGreaterThanOrEqual(TEXT);
      expect(ratio(paint.edge, ...grounds)).toBeGreaterThanOrEqual(MARK);
    }
  });

  it.each(['dots', 'lines', 'pills'] as const)('the %s, current and not, which differ', (variant) => {
    for (const { onPhoto, grounds } of places(variant)) {
      const active = markPaint(theme, { variant, color, onPhoto, isActive: true });
      const idle = markPaint(theme, { variant, color, onPhoto, isActive: false });
      expect(ratio(active.edge, ...grounds)).toBeGreaterThanOrEqual(MARK);
      expect(ratio(idle.edge, ...grounds)).toBeGreaterThanOrEqual(MARK);
      expect(idle.fill).not.toBe(active.fill);
    }
  });

  it.each([true, false])('the arrows, surface %s, at rest and pressed', (surface) => {
    const { ground, pressedGround, ink } = arrowPaint(theme, color, surface);
    for (const photo of PHOTOS) expect(ratio(ink, photo, ground)).toBeGreaterThanOrEqual(MARK);
    expect(ratio(ink, pressedGround)).toBeGreaterThanOrEqual(MARK);
    expect(pressedGround).not.toBe(ground);
  });
});

describe.each(['light', 'dark'] as const)('what takes no colour prop reads, %s', (mode) => {
  const paint = thumbnailPaint(createUiTheme({ mode }));

  it('the current thumbnail border and the number of a slide with no photo', () => {
    for (const photo of PHOTOS) expect(ratio(paint.edge, photo, paint.ground)).toBeGreaterThanOrEqual(MARK);
    expect(ratio(paint.ink, paint.tile)).toBeGreaterThanOrEqual(TEXT);
  });
});

it('white words read on the scrim over any photo', () => {
  expect(decomposeColor(PHOTO_SCRIM).values[3]).toBe(COUNTER_SCRIM_ALPHA);
  for (const photo of PHOTOS) expect(ratio('#fff', photo, PHOTO_SCRIM)).toBeGreaterThanOrEqual(TEXT);
});
