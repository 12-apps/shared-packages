import { describe, expect, it } from 'vitest';

import { alarmLook, closeLook, countLook } from './Tabs.inks';
import { tabsPaint } from './Tabs.paint.native';
import { decomposeColor } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

/** Red, green and blue of `layers` as the eye sees them, the first at the bottom. */
const seen = (...layers: string[]): number[] =>
  layers.filter((layer) => layer !== 'transparent').reduce<number[]>((under, layer) => {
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
  const lights = [luminance(seen(...grounds, ink)), luminance(seen(...grounds))];
  return (Math.max(...lights) + 0.05) / (Math.min(...lights) + 0.05);
};

const TEXT = 4.5;
const GLYPH = 3;

type Variant = 'default' | 'enclosed' | 'pills';
/** The tabs a count and a close glyph are drawn on. */
const TABS: [Variant, boolean][] = [['default', false], ['enclosed', false], ['pills', true]];

describe.each(['light', 'dark'] as const)('what Tabs paints reads, %s', (mode) => {
  const theme = createUiTheme({ mode });
  const { background, danger } = theme.palette;
  const paint = (variant: Variant) =>
    tabsPaint(theme, {
      variant,
      size: 'md',
      density: 'normal',
      color: 'primary',
      orientation: 'horizontal',
      scrollable: false,
      centered: false,
      viewportWidth: undefined,
    });
  const off = { selected: false, disabled: false, pressed: false };
  const groundOf = (variant: Variant, state: typeof off): string => (paint(variant).tab(state).backgroundColor ?? 'transparent') as string;

  it.each([
    ['default', true],
    ['pills', true],
    ['enclosed', false],
    ['enclosed', true],
  ] as const)('the label of an idle %s tab, pressed %s', (variant, pressed) => {
    const state = { ...off, pressed };
    const ink = paint(variant).label(state).color as string;
    expect(ratio(ink, background.paper, groundOf(variant, state))).toBeGreaterThanOrEqual(TEXT);
  });

  it('the label of a pressed selected pill', () => {
    const state = { ...off, selected: true, pressed: true };
    const ink = paint('pills').label(state).color as string;
    expect(ratio(ink, groundOf('pills', state))).toBeGreaterThanOrEqual(TEXT);
  });

  it.each(['neutral', 'warning', 'danger'] as const)('a %s count, on a plain tab, an idle enclosed one and a selected pill', (tone) => {
    for (const [variant, selected] of TABS) {
      for (const hot of [false, true]) {
        const { ground, ink } = countLook(theme, tone, danger, { variant, selected, hot }, true);
        expect(ratio(ink, background.paper, groundOf(variant, { ...off, selected, pressed: hot }), ground)).toBeGreaterThanOrEqual(TEXT);
      }
    }
  });

  it('the badge', () => {
    const { ground, ink } = alarmLook(theme, danger);
    expect(ratio(ink, ground)).toBeGreaterThanOrEqual(TEXT);
  });

  it.each([false, true])('the close glyph, on a plain tab, an idle enclosed one and a selected pill, pressed %s', (pressed) => {
    for (const [variant, selected] of TABS) {
      for (const hot of [false, true]) {
        const { ground, ink } = closeLook(theme, danger, { variant, selected, hot })[pressed ? 'hot' : 'rest'];
        expect(ratio(ink, background.paper, groundOf(variant, { ...off, selected, pressed: hot }), ground)).toBeGreaterThanOrEqual(GLYPH);
      }
    }
  });
});
