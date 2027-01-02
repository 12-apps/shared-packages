import { describe, expect, it } from 'vitest';

import { alpha, isReadable, shareOf } from '../color';
import { glassOf, paneOf } from '../glass';
import { inkFor } from '../ink-for';
import { createUiTheme } from '../theme';

const READABLE = ['#36c', '#3366cc', '#3366cc80', 'rgb(20, 40, 200)', 'rgba(20, 40, 200, 0.5)', 'hsl(220, 60%, 50%)', 'hsla(220, 60%, 50%, 0.3)'];
const UNREADABLE = ['color(display-p3 0.2 0.4 0.9)', 'var(--brand)', 'transparent', 'red', 'oklch(0.6 0.2 250)'];

describe('shareOf', () => {
  it.each(READABLE)('is the same string as `alpha` for %s', (color) => {
    for (const share of [0, 0.07, 0.4, 1]) expect(shareOf(color, share)).toBe(alpha(color, share));
  });

  it.each(UNREADABLE)('leaves the share of %s to the browser', (color) => {
    expect(shareOf(color, 0.4)).toBe(`color-mix(in srgb, ${color} 40%, transparent)`);
  });

  it.each(UNREADABLE)('makes a pane of %s that is not readable, and the ink over it is held as if it were not there', (color) => {
    const theme = createUiTheme({ mode: 'light' });
    const pane = glassOf(paneOf(color, 0.4));
    expect(isReadable(pane)).toBe(false);
    for (const ink of ['#888888', theme.palette.text.primary]) expect(inkFor(theme, { ink, on: [[pane]] })).toBe(inkFor(theme, { ink }));
  });
});
