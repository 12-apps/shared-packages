/**
 * A NATIVE BUTTON'S LABEL MAKES 4.5:1 AT REST (FUT-4894).
 *
 * The web rule (Button.rest.contrast.test.ts) read from the paint the native
 * Button builds: the label against its rest fill (solid, gradient's first
 * stop) or against the page and the paper (the variants with no fill of
 * their own; glass's 10% paper is measured as the paper), light and dark,
 * and on a host palette whose white label sits at 4.49:1 on `main`.
 */
import { describe, expect, it } from 'vitest';

import { getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { inkOn } from './Button.hover';
import { buttonPalette } from './Button.metrics';
import { paintFor } from './Button.native.paint';

const HAIR = { main: '#6465f1', contrastText: '#ffffff' };
const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const VARIANTS = ['solid', 'outline', 'ghost', 'text', 'glass', 'gradient'] as const;
const THEMES = [
  ['light', createUiTheme({ mode: 'light' })],
  ['dark', createUiTheme({ mode: 'dark' })],
  ['host dark (white at 4.49:1)', createUiTheme({ mode: 'dark', palette: { primary: HAIR, danger: HAIR } })],
] as const;

const ratio = (ink: string, fill: string): number => getContrastRatio(inkOn(ink, fill), fill);

describe.each(THEMES)('native Button at rest, %s theme', (_name, theme) => {
  const { paper, default: page } = theme.palette.background;

  describe.each(VARIANTS)('%s', (variant) => {
    it.each(COLORS)('%s: the label makes 4.5:1 on what it is painted on', (color) => {
      const paint = paintFor(theme, variant, color, buttonPalette(theme, color), false);
      const ink = String((paint.label as { color: string }).color);
      const filled = variant === 'solid' || variant === 'gradient';
      const grounds = filled ? [String(paint.container.backgroundColor)] : [page, paper];

      for (const ground of grounds) expect(ratio(ink, ground), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    });
  });
});

describe('a palette that already passes keeps its pair', () => {
  it('light success solid keeps white on main', () => {
    const theme = createUiTheme({ mode: 'light' });
    const paint = paintFor(theme, 'solid', 'success', buttonPalette(theme, 'success'), false);
    expect(paint.container.backgroundColor).toBe(theme.palette.success.main);
    expect((paint.label as { color: string }).color).toBe(theme.palette.success.contrastText);
  });
});

describe('the native Button reads the floors its theme declares (FUT-8028)', () => {
  // The seed states its ink, so the theme hands the pair over as typed and the button's own floor is what holds it.
  const paint = (text: number, variant: 'solid' | 'outline' | 'gradient') => {
    const theme = createUiTheme({ contrast: { text }, palette: { primary: { main: '#6366F1', contrastText: '#fff' } } });
    return paintFor(theme, variant, 'primary', buttonPalette(theme, 'primary'), false);
  };

  it.each([3, 4.5, 7])('labels at %s', (text) => {
    const solid = paint(text, 'solid');
    expect(ratio(String(solid.label.color), String(solid.container.backgroundColor))).toBeGreaterThanOrEqual(text);
    const gradient = paint(text, 'gradient');
    expect(ratio(String(gradient.label.color), String(gradient.container.backgroundColor))).toBeGreaterThanOrEqual(text);
    expect(ratio(String(paint(text, 'outline').label.color), '#fff')).toBeGreaterThanOrEqual(text);
  });

  it('keeps the seed at 3', () => {
    expect(paint(3, 'solid').container.backgroundColor).toBe('#6366F1');
  });
});
