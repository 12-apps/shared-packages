/** What the `Menubar` paints where the package's faint washes and glass hide a slip: strong washes, a store's own greys, and a gradient's stops (FUT-8241). */
import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { SETTINGS } from '../../../../test-utils/__tests__/contrast-grid';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { brandRamp } from '../../../../tokens/brand-ramp';
import { shareOf } from '../../../../tokens/color';
import { paintedOver } from '../../../../tokens/hold-contrast';
import { paintedBy } from '../../../../tokens/page-around';
import { createUiTheme } from '../../../../tokens/theme';
import { ITEM_WASH } from '../Menubar.metrics';
import { barPaint, type BarProps, type BarRequest, groupPaint } from '../Menubar.paint';

const faint = (ink: string): string => shareOf(ink, ITEM_WASH);
/** A wash so strong that an ink which reads on a fill of middling light is lost on it. */
const strong = (ink: string): string => shareOf(ink, 0.5);
const THIN: BarProps = { variant: 'glass', glass: true };

const over = (ground: string, ...washes: string[]): string => washes.reduce((under, wash) => paintedOver([wash], [under]).join(), ground);
const mostOn = (ground: string): number => Math.max(exactSeen('#000', ground), exactSeen('#fff', ground));

describe.each(SETTINGS)('$name', ({ theme, text }) => {
  const { primary, danger } = theme.palette;
  const request = (more: Partial<BarRequest>): BarRequest => ({ role: primary, washed: faint, ...more });
  const fills = [primary.main, danger.main];

  it.each(fills)('gives a strong wash way on %s, and on the page keeps it', (fill) => {
    const around = paintedBy(theme, { own: [fill] });
    for (const { ink, wash } of [barPaint(around, request({ transparent: true, washed: strong })), groupPaint(around, strong)]) {
      const ground = over(fill, wash);
      expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(Math.min(text, mostOn(ground)) - 0.01);
    }
    const typed = 'rgba(1, 2, 3, 0.5)';
    expect(groupPaint(theme, () => typed).wash).toBe(typed);
  });

  it('writes a group in the primary as it was typed on a fill where that reads', () => {
    const grounds = ['#000000', over('#000000', faint(primary.main))];
    const typedReads = grounds.every((ground) => exactSeen(primary.main, ground) >= text);
    const { ink } = groupPaint(paintedBy(theme, { own: ['#000000'] }), faint);
    expect(ink === primary.main).toBe(typedReads);
  });

  it("draws the line under a brand's own bar as the theme solved it", () => {
    expect(barPaint(theme, request({ variant: 'bordered', color: 'primary' })).line).toBe(primary.outline ?? primary.main);
  });

  it('runs a gradient bar from the lighter stop of its role to the darker', () => {
    const { light, dark, hover = dark } = brandRamp(theme, 'primary', danger);
    const { ground, own } = barPaint(theme, request({ variant: 'gradient', gradient: true, color: 'danger', role: danger }));
    expect([ground, own]).toEqual([light, [light, hover]]);
  });

  it("holds a word on a gradient Card's stops, as its controls are", () => {
    const stops = [primary.light, primary.dark];
    const card = paintedBy(theme, { fill: true, stops });
    const best = Math.max(...['#000', '#fff'].map((ink) => Math.min(...stops.map((stop) => exactSeen(ink, stop)))));
    for (const { ink } of [barPaint(card, request({ transparent: true })), groupPaint(card, faint)]) {
      for (const stop of stops) expect(exactSeen(ink, stop)).toBeGreaterThanOrEqual(Math.min(text, best) - 0.005);
    }
  });
});

describe.each(['light', 'dark'] as const)('a plain MUI theme, %s', (mode) => {
  // White reads at 4.47 on this primary: the ink gives way, and the fill does not.
  const theme = createTheme({ palette: { mode, primary: { main: '#6366f1' }, secondary: { main: '#8b5cf6' } } });

  it.each(['primary', 'secondary'] as const)("never moves the store's %s, and puts the ink on it that reads", (color) => {
    const role = theme.palette[color];
    for (const variant of ['default', 'bordered', 'gradient'] as const) {
      const { ground, own, ink } = barPaint(theme, { variant, color, role, washed: faint });
      expect([ground, own]).toEqual([role.main, [role.main]]);
      expect(exactSeen(ink, role.main)).toBeGreaterThanOrEqual(4.495);
    }
    expect(barPaint(theme, { variant: 'bordered', color, role, washed: faint }).line).toBe(role.main);
  });

  it('never moves the primary under a neutral gradient', () => {
    expect(barPaint(theme, { variant: 'gradient', role: theme.palette.primary, washed: faint }).ground).toBe('#6366f1');
  });
});

describe('a store that writes in a grey at the edge of its number', () => {
  const { palette, ...rest } = createUiTheme();
  /** Spread over the made theme, which would solve the grey itself. */
  const bar = (page: string, paper: string, ink: string, more: Partial<BarRequest>) =>
    barPaint({ ...rest, palette: { ...palette, background: { ...palette.background, default: page, paper }, text: { ...palette.text, primary: ink } } }, { role: palette.primary, washed: faint, ...more });
  const reads = (ink: string, ...grounds: string[]): void => grounds.forEach((ground) => expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(4.495));

  it('has it held on its paper, and under the wash there', () => {
    const { ink, wash } = bar('#ffffff', '#8a8a8a', '#666666', {});
    reads(ink, '#8a8a8a', over('#8a8a8a', wash));
  });

  it('has it held on the glass, which is darker than a red page and a green paper both', () => {
    const { ink, wash, ground } = bar('#f06060', '#30b030', '#282828', THIN);
    const glass = over('#f06060', ground);
    reads(ink, glass, over(glass, wash));
  });
});
