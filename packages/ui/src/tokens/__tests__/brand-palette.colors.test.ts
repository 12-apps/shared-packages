import { describe, expect, it } from 'vitest';

import { type BrandPaletteInput, solveBrandColors, solveBrandPalette } from '../brand-palette';
import { createUiTheme } from '../theme';
import { MODES, PAIRS } from './brand-palette.pairs';

/** The twelve named pairs (pale, deep, vivid, grey, near white, near black) and thirty drawn ones, then what a host may also pass. */
const BRANDS: Omit<BrandPaletteInput, 'mode'>[] = [
  ...PAIRS.slice(0, 42).map(([primary, secondary]) => ({ primary, secondary })),
  { primary: '#7A1FA2', secondary: '#7A1FA2' },
  { primary: '#7A1FA2' },
  { secondary: '#C2F0D0', primary: null },
  { primary: '#abc', secondary: '' },
  {},
];
const SETTINGS = MODES.flatMap((mode) => [3.5, 4.5, 7].map((text) => ({ mode, text })));

describe('the colours of a palette without its report (FUT-9367)', () => {
  it.each(SETTINGS)('are those of the whole palette, in $mode at $text', ({ mode, text }) => {
    expect(BRANDS.length).toBeGreaterThan(36);
    let reported = 0;
    for (const brand of BRANDS) {
      const input = { ...brand, mode, contrast: { text } };
      const { belowDeclared, ...colors } = solveBrandPalette(input);
      expect(solveBrandColors(input)).toStrictEqual(colors);
      reported += belowDeclared.length;
    }
    // At AAA some pair has something to report, so what is left out here is not always an empty list.
    if (text === 7) expect(reported).toBeGreaterThan(0);
  });

  it.each(MODES)('build the same theme in %s', (mode) => {
    const input = { primary: '#1B263B', secondary: '#F8D7A8', mode };
    expect(JSON.stringify(createUiTheme({ brandPalette: solveBrandColors(input) }))).toBe(JSON.stringify(createUiTheme({ brandPalette: solveBrandPalette(input) })));
  });

  it('refuse what the solver refuses', () => {
    expect(() => solveBrandColors({ primary: 'red', mode: 'light' })).toThrow(RangeError);
  });

  it('do not compile where the report is read from them', () => {
    const colors = solveBrandColors({ primary: '#1B263B', mode: 'light' });
    // @ts-expect-error the colours carry no report: a host that reads one has to solve with `solveBrandPalette`.
    expect(colors.belowDeclared).toBeUndefined();
    expect(Object.keys(colors)).not.toContain('belowDeclared');
    expect(colors.uiPalette.primary.main).toBe('#1B263B');
  });
});
