import { describe, expect, it } from 'vitest';

import { background } from './box-colors';
import { blend, decomposeColor, getContrastRatio } from '../../../tokens/color';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { inkOf } from '../../typography/Text/Text.ink';
import { BOX_BUTTON_SHADE } from '../BoxButton/BoxButton.metrics';

/** WCAG 1.4.3: body text holds 4.5:1 on its ground. */
const MIN = 4.5;
const SIGNALS = ['success', 'warning', 'danger', 'info'] as const;
type Signal = (typeof SIGNALS)[number];

/** A colour as the eye sees it on an opaque ground: a translucent ink (the default body ink is one) flattened over it. */
const over = (ground: string, color: string): string => blend(ground, color, decomposeColor(color).values[3] ?? 1);

/** What CSS `brightness(k)` leaves of an opaque colour: each channel times `k`, capped at 255. */
function shaded(color: string, k: number): string {
  const [r = 0, g = 0, b = 0] = decomposeColor(color).values;
  const [sr, sg, sb] = [r, g, b].map((channel) => Math.min(255, Math.round(channel * k)));
  return `rgb(${sr}, ${sg}, ${sb})`;
}

/** The ink a `Text` draws in the default theme, as `Text` resolves it. */
function inkIn(theme: UiTheme, color: 'neutral' | Signal, ink: 'main' | 'onTint'): string {
  const { palette } = theme;
  return inkOf(color, ink, {
    mode: palette.mode,
    text: palette.text,
    paper: palette.background.paper,
    page: palette.background.default,
    role: color === 'neutral' ? undefined : palette[color],
    washes: [palette.action.hover, palette.action.selected],
  });
}

/** The ratio of an ink on a ground, both under one brightness (1 is at rest). */
function ratio(ground: string, ink: string, k = 1): number {
  const seen = over(ground, ink);
  return getContrastRatio(shaded(seen, k), shaded(ground, k));
}

/**
 * The pairs `Box.md` names for text on a soft ground (FUT-9157), in the lib's
 * default theme. `soft-warning` takes `neutral` alone: its `onTint` ink is
 * 3.47:1 by day, which the last case pins so the doc and the story change the
 * day the theme's inks do.
 */
describe.each(['light', 'dark'] as const)('Box soft grounds: contrast of the named inks (%s)', (mode) => {
  const theme = createUiTheme({ mode });
  const ground = (signal: Signal) => background(theme, `soft-${signal}`);

  it.each(SIGNALS)('neutral holds 4.5:1 on soft-%s', (signal) => {
    expect(ratio(ground(signal), inkIn(theme, 'neutral', 'main'))).toBeGreaterThanOrEqual(MIN);
  });

  it.each(['success', 'danger', 'info'] as const)('%s onTint holds 4.5:1 on its soft ground', (signal) => {
    expect(ratio(ground(signal), inkIn(theme, signal, 'onTint'))).toBeGreaterThanOrEqual(MIN);
  });

  it.each(Object.values(BOX_BUTTON_SHADE))('under the hover shade x%s, neutral on raised and success onTint on soft-success hold 4.5:1', (k) => {
    // Native names `raised` the paper; the web's default is the same colour.
    const raised = background(theme, 'raised');
    expect(ratio(raised, inkIn(theme, 'neutral', 'main'), k)).toBeGreaterThanOrEqual(MIN);
    expect(ratio(ground('success'), inkIn(theme, 'success', 'onTint'), k)).toBeGreaterThanOrEqual(MIN);
    expect(ratio(ground('success'), inkIn(theme, 'neutral', 'main'), k)).toBeGreaterThanOrEqual(MIN);
  });
});

it('warning onTint is under 4.5:1 on soft-warning by day, which is why Box.md names neutral alone there', () => {
  const theme = createUiTheme({ mode: 'light' });
  expect(ratio(background(theme, 'soft-warning'), inkIn(theme, 'warning', 'onTint'))).toBeLessThan(MIN);
});
