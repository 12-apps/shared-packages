import { describe, expect, it } from 'vitest';

import { closeLook, countLook, solidLook, tabsPaint } from './Tabs.paint.native';
import { decomposeColor } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

/** Red, green and blue of `layers` as the eye sees them, the first at the bottom. */
const seen = (...layers: string[]): number[] =>
  layers.reduce<number[]>((under, layer) => {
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

describe.each(['light', 'dark'] as const)('what Tabs paints reads, %s', (mode) => {
  const theme = createUiTheme({ mode });
  const { background, primary } = theme.palette;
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
  const groundOf = (variant: Variant, state: typeof off): string => paint(variant).tab(state).backgroundColor as string;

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
    const { ground, ink } = countLook(theme, tone);
    expect(ratio(ink, background.paper, ground)).toBeGreaterThanOrEqual(TEXT);
    expect(ratio(ink, background.paper, groundOf('enclosed', off), ground)).toBeGreaterThanOrEqual(TEXT);
    expect(ratio(ink, primary.main, ground)).toBeGreaterThanOrEqual(TEXT);
  });

  it('the badge', () => {
    const { ground, ink } = solidLook(theme, theme.palette.danger);
    expect(ratio(ink, ground)).toBeGreaterThanOrEqual(TEXT);
  });

  it.each([false, true])('the close glyph, on a plain tab, an idle enclosed one and a selected pill, pressed %s', (pressed) => {
    const plain = closeLook(theme, false, pressed);
    const solid = closeLook(theme, true, pressed);
    const washed = (look: typeof plain): string[] => (look.ground === 'transparent' ? [] : [look.ground]);
    expect(ratio(plain.ink, background.paper, ...washed(plain))).toBeGreaterThanOrEqual(GLYPH);
    expect(ratio(plain.ink, background.paper, groundOf('enclosed', off), ...washed(plain))).toBeGreaterThanOrEqual(GLYPH);
    expect(ratio(solid.ink, primary.main, ...washed(solid))).toBeGreaterThanOrEqual(GLYPH);
  });
});

describe.each(['light', 'dark'] as const)('a theme that declares 7:1 for text, %s', (mode) => {
  const theme = createUiTheme({ mode, contrast: { text: 7 } });
  const pill = tabsPaint(theme, {
    variant: 'pills',
    size: 'md',
    density: 'normal',
    color: 'primary',
    orientation: 'horizontal',
    scrollable: false,
    centered: false,
    viewportWidth: undefined,
  });

  it.each([false, true])('a selected pill, pressed %s', (pressed) => {
    const state = { selected: true, disabled: false, pressed };
    const ground = pill.tab(state).backgroundColor as string;
    expect(ratio(pill.label(state).color as string, ground)).toBeGreaterThanOrEqual(7);
  });

  it.each(['neutral', 'warning', 'danger'] as const)('a %s count', (tone) => {
    const { ground, ink } = countLook(theme, tone);
    expect(ratio(ink, theme.palette.background.paper, ground)).toBeGreaterThanOrEqual(7);
  });
});

/** The badge hangs over the pill's corner on its own opaque fill, so the label is read on that fill. */
describe.each([3, 4.5, 7])('the floating badge and the counts under a declared %s:1', (text) => {
  it.each(['light', 'dark'] as const)('hold it on their own ground, %s', (mode) => {
    const theme = createUiTheme({ mode, contrast: { text } });
    const badge = solidLook(theme, theme.palette.danger);
    expect(ratio(badge.ink, badge.ground)).toBeGreaterThanOrEqual(text);
    for (const tone of ['neutral', 'warning', 'danger'] as const) {
      const { ground, ink } = countLook(theme, tone);
      for (const under of [theme.palette.background.paper, theme.palette.primary.main]) {
        expect(ratio(ink, under, ground), tone).toBeGreaterThanOrEqual(text);
      }
    }
  });
});
