import { createTheme } from '@mui/material/styles';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { exactSeen } from './measure';
import { muiThemeOptionsFrom, uiThemeFromMui } from '../../provider/mui-bridge';
import { blend, decomposeColor } from '../color';
import { holdContrast } from '../hold-contrast';
import { ABSOLUTE_INK } from '../ink.core';
import { inkFor, paintFill } from '../ink-for.entry';
import type { InkTheme } from '../ink-for.entry';
import { accentFor } from '../scales';
import { createUiTheme, type UiPaletteKey, type UiTheme } from '../theme';

const ROLES: UiPaletteKey[] = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'];
const STOCK: UiPaletteKey[] = ['success', 'warning', 'info', 'danger', 'neutral'];
const MODES = ['light', 'dark'] as const;
const SEEDS = [undefined, '#0E9F6E', '#D42B1F', '#1565C0', 'rgba(21, 101, 192, 0.6)'];

const at = (text: number | undefined, mode: 'light' | 'dark' = 'light', seed?: string): UiTheme =>
  createUiTheme({ mode, contrast: { text }, palette: seed ? { primary: seed, secondary: seed } : {} });
const web = (ui: UiTheme) => createTheme(muiThemeOptionsFrom(ui));
const plain = ({ palette }: Pick<UiTheme, 'palette'>): string[] => [palette.background.default, palette.background.paper];
const worst = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));
/** The channels as shares of the strongest one: darkening keeps them, but for a channel's rounding. */
const shares = (color: string): number[] => {
  const { values } = decomposeColor(color);
  return values.map((channel) => channel / Math.max(...values));
};
const expectSameHue = (color: string, as: string) =>
  shares(as).forEach((share, i) => expect(Math.abs((shares(color)[i] ?? 0) - share), `${color} against ${as}`).toBeLessThan(0.02));

afterEach(() => vi.restoreAllMocks());

describe.each(MODES)('the theme in %s mode', (mode) => {
  it.each(SEEDS)('writes every role and the muted text at the declared ratio on page and paper (seed %s)', (seed) => {
    for (const text of [undefined, 7]) {
      const native = at(text, mode, seed);
      for (const theme of [native, uiThemeFromMui(web(native))]) {
        for (const key of ROLES) expect(worst(theme.palette[key].ink ?? '', plain(theme)), key).toBeGreaterThanOrEqual(text ?? 4.5);
        expect(worst(theme.palette.text.secondary, plain(theme))).toBeGreaterThanOrEqual(text ?? 4.5);
      }
    }
  });

  it('gives MUI the same inks, and a bare MUI theme its own', () => {
    const native = at(7, mode);
    expect(web(native).palette.error.ink).toBe(native.palette.danger.ink);
    expect(uiThemeFromMui(web(native)).palette.neutral.ink).toBe(native.palette.neutral.ink);
    const bare = uiThemeFromMui(createTheme({ palette: { mode } }));
    for (const key of ROLES) expect(worst(bare.palette[key].ink ?? '', plain(bare)), key).toBeGreaterThanOrEqual(4.5);
  });

  it('moves no stock fill and no muted text at the default', () => {
    const [today, loose] = [at(undefined, mode).palette, at(3, mode).palette];
    for (const key of STOCK) {
      expect(today[key].main).toBe(loose[key].main);
      expect(today[key].declared).toBeUndefined();
    }
    expect(today.text.secondary).toBe(mode === 'light' ? 'rgba(0, 0, 0, 0.6)' : 'rgba(255, 255, 255, 0.7)');
  });

  it('moves a stock fill at 7 until its own ink reads on it, web and native, keeping its hue', () => {
    const native = at(7, mode);
    for (const key of STOCK) {
      const { main, contrastText } = native.palette[key];
      const readable = Math.max(exactSeen('#000', main), exactSeen('#fff', main));
      expect(readable, key).toBeGreaterThanOrEqual(7);
      expect(accentFor(web(native), key).main, key).toBe(main);
      if (native.palette[key].declared) expect(exactSeen(contrastText, main), key).toBeGreaterThanOrEqual(7);
    }
  });
});

it('keeps the hue of a stock fill it darkens', () => {
  for (const key of STOCK) expectSameHue(at(7).palette[key].main, at(undefined).palette[key].main);
});

it.each([5, 6, 7])('moves a dark stock fill until it reads as a word on a lifted surface too (%s)', (text) => {
  const theme = at(text, 'dark');
  const lifted = plain(theme).map((ground) => blend(ground, '#fff', 0.051));
  const moved = STOCK.filter((key) => theme.palette[key].declared);
  expect(moved).toContain('neutral');
  for (const key of moved) {
    const { main, contrastText, declared } = theme.palette[key];
    expect(worst(main, [...plain(theme), ...lifted]), key).toBeGreaterThanOrEqual(text);
    expect(exactSeen(contrastText, main), key).toBeGreaterThanOrEqual(text);
    expect(declared?.main, key).toBe(at(undefined, 'dark').palette[key].main);
  }
});

it('takes the dark danger to the step the outlined Button takes from the stock red', () => {
  const grounds = plain(at(7, 'dark')).map((ground) => blend(ground, '#fff', 0.051));
  expect(at(7, 'dark').palette.danger.main).toBe(holdContrast('#f44336', grounds, 7, ABSOLUTE_INK));
});

it('keeps the pair a host states, at any ratio', () => {
  const { success } = createUiTheme({ contrast: { text: 7 }, palette: { success: { main: '#2e7d32', contrastText: '#fff' } } }).palette;
  expect([success.main, success.contrastText]).toEqual(['#2e7d32', '#fff']);
});

describe('inkFor', () => {
  it('keeps an ink that reads, byte for byte', () => {
    expect(inkFor(at(undefined), { ink: '#1B5E20' })).toBe('#1B5E20');
    expect(inkFor(at(undefined), { ink: 'text.secondary' })).toBe('rgba(0, 0, 0, 0.6)');
  });

  it('takes the nearest shade of the same colour, one step short of which does not read', () => {
    const ink = inkFor(at(undefined), { ink: '#ed6c02' });
    expect(exactSeen(ink, '#fff')).toBeGreaterThanOrEqual(4.5);
    expect(exactSeen(ink, '#fff')).toBeLessThan(5);
    expectSameHue(ink, '#ed6c02');
  });

  it('goes the shorter way where both ways read', () => {
    // On this grey, 3:1 is reached by a paler pink long before a dark one.
    const theme = createUiTheme({ contrast: { nonText: 3 } });
    const pink = '#ffb0c0';
    const ink = inkFor(theme, { ink: pink, on: ['#808080'], as: 'nonText' });
    expect(exactSeen(ink, '#808080')).toBeGreaterThanOrEqual(3);
    expect(exactSeen(ink, '#000')).toBeGreaterThan(exactSeen(pink, '#000'));
  });

  it('makes a see-through ink denser before it changes its shade', () => {
    expect(inkFor(at(7), { ink: 'text.secondary' })).toMatch(/^rgba\(0, 0, 0, 0\.6\d\)$/);
  });

  it('falls to black or white where no shade reads', () => {
    expect(inkFor(at(21), { ink: '#ed6c02' })).toBe('#000');
    expect(inkFor(at(21, 'dark'), { ink: '#ed6c02', on: ['#000'] })).toBe('#fff');
  });

  it('reads the ratio of the use it is for from the theme, text when left out', () => {
    const theme = createUiTheme({ contrast: { text: 7, large: 4.5, nonText: 3 } });
    const ratio = (as?: 'text' | 'large' | 'nonText') => exactSeen(inkFor(theme, { ink: '#ed6c02', as }), '#fff');
    expect(ratio()).toBeGreaterThanOrEqual(7);
    expect(ratio('text')).toBe(ratio());
    expect(ratio('large')).toBeGreaterThanOrEqual(4.5);
    expect(ratio('large')).toBeLessThan(7);
    expect(inkFor(theme, { ink: '#ed6c02', as: 'nonText' })).toBe('#ed6c02');
  });

  it('measures the layers as they are painted, one over the other', () => {
    const theme = at(undefined);
    const wash = 'rgba(99, 102, 241, 0.3)';
    const once = blend('#fff', '#6366F1', 0.3);
    const ink = inkFor(theme, { ink: 'primary', on: [wash, wash] });
    expect(exactSeen(ink, blend(once, '#6366F1', 0.3))).toBeGreaterThanOrEqual(4.5);
    expect(ink).not.toBe(inkFor(theme, { ink: 'primary', on: [wash] }));
  });

  it('reads on every stop of a gradient layer', () => {
    const stops = ['#1b5e20', '#0d47a1'];
    const ink = inkFor(at(undefined), { ink: 'warning', on: [stops] });
    expect(worst(ink, stops)).toBeGreaterThanOrEqual(4.5);
  });

  it('answers alike for a UiTheme and the MUI theme made of it', () => {
    for (const mode of MODES) {
      const native = at(7, mode, SEEDS[4]);
      for (const ink of [...ROLES, 'text.secondary']) expect(inkFor(web(native), { ink }), ink).toBe(inkFor(native, { ink }));
    }
  });

  it('gives a bare MUI theme the default ratio', () => {
    expect(exactSeen(inkFor(createTheme(), { ink: 'warning' }), '#fff')).toBeGreaterThanOrEqual(4.5);
  });

  it('refuses at compile time a written-out theme that forgot its contrast', () => {
    const { palette } = at(undefined);
    // @ts-expect-error `contrast` is missing: it would be read as the default in silence.
    const forgot: InkTheme = { palette };
    expect(forgot).toBeDefined();
  });
});

describe('a colour it cannot read', () => {
  it('is reported once in development, and never counts as passing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(inkFor(at(undefined), { ink: 'var(--ink-a)' })).toBe('#000');
    expect(inkFor(at(undefined, 'dark'), { ink: 'var(--ink-a)' })).toBe('#fff');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('var(--ink-a)');
  });

  it('is reported for a layer and a fill too, and the ink is held on what can be read', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const ink = inkFor(at(undefined), { ink: 'warning', on: ['#fff', 'var(--wash-b)'] });
    expect(exactSeen(ink, '#fff')).toBeGreaterThanOrEqual(4.5);
    paintFill(at(undefined), { fill: 'rgb(1 2 3)' });
    expect(warn.mock.calls.map(([line]) => String(line))).toEqual([expect.stringContaining('var(--wash-b)'), expect.stringContaining('rgb(1 2 3)')]);
  });

  it('is not reported in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(inkFor(at(undefined), { ink: 'var(--ink-c)' })).toBe('#000');
    expect(warn).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });
});

describe('paintFill', () => {
  it.each(MODES)('writes a readable ink on every role, at 4.5 and at 7 (%s)', (mode) => {
    for (const text of [4.5, 7]) {
      for (const seed of SEEDS) {
        const theme = at(text, mode, seed);
        for (const key of ROLES) {
          const { fill, ink } = paintFill(theme, { fill: key });
          expect(exactSeen(ink, fill), `${key} ${text} ${seed}`).toBeGreaterThanOrEqual(text);
          expect(paintFill(web(theme), { fill: key }), key).toEqual({ fill, ink });
        }
      }
    }
  });

  it('keeps the pair of a role that reads, and returns the fill as given', () => {
    const theme = at(undefined);
    const { main, contrastText } = theme.palette.primary;
    expect(paintFill(theme, { fill: 'primary' })).toEqual({ fill: main, ink: contrastText });
    expect(paintFill(theme, { fill: '#fafafa' })).toEqual({ fill: '#fafafa', ink: theme.palette.text.primary });
  });

  it('never moves a fill, even one no ink reads on', () => {
    expect(paintFill(at(7), { fill: '#808080' })).toEqual({ fill: '#808080', ink: '#000' });
  });

  it('holds the ink it is asked for on the fill', () => {
    const { fill, ink } = paintFill(at(undefined), { fill: '#0d47a1', ink: 'primary' });
    expect(exactSeen(ink, fill)).toBeGreaterThanOrEqual(4.5);
    expect(ink).not.toMatch(/^#(fff|000)$/);
  });

  it('writes one ink that reads on every stop of a gradient', () => {
    const stops = ['#1b5e20', '#0d47a1'] as const;
    const { fill, ink } = paintFill(at(undefined), { fill: stops });
    expect(fill).toEqual(stops);
    expect(worst(ink, stops)).toBeGreaterThanOrEqual(4.5);
  });

  it('measures a see-through fill over what is under it', () => {
    const glass = 'rgba(0, 0, 0, 0.7)';
    const { ink } = paintFill(at(undefined), { fill: glass, on: ['#fff'] });
    expect(exactSeen(ink, blend('#fff', '#000', 0.7))).toBeGreaterThanOrEqual(4.5);
  });
});
