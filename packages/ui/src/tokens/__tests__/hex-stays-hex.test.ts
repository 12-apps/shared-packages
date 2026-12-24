import { createTheme } from '@mui/material/styles';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { cardGradient } from '../../components/layout/Card/Card.gradient';
import { inFormOf } from '../color';
import { isRole, onGrounds, type SolidShades } from '../palette-role';
import { surfaceTheme } from '../surface-theme';
import { createUiTheme, type UiTheme } from '../theme';

/**
 * A role typed as hex is published as hex once the theme has moved it: a PDF writer, a palette editor and a native
 * screen all read `theme.palette.<role>` with a parser of their own, and one that knows `#rrggbb` alone printed a
 * moved brand as its grey fallback.
 */
const HEX = /^#[0-9a-f]{6}$/i;
/** The ink of a pair: hex too, in the short form of MUI's `#fff` as well, or MUI's own see-through dark ink. */
const INK = /^(#[0-9a-f]{3}|#[0-9a-f]{6}|rgba\(0, 0, 0, 0\.87\))$/i;
const SHADES = ['main', 'light', 'dark', 'hover'] as const;

const BRANDS = [undefined, '#0d3b66', '#00a859', '#a8d5ba', '#0f766e', '#ff0000', '#ffb300'];
const themes = (['light', 'dark'] as const).flatMap((mode) =>
  BRANDS.flatMap((primary) => [3, 4.5, 7].map((text) => ({
    name: `${mode}, ${primary ?? 'the stock brand'}, text ${text}`,
    ui: createUiTheme({ mode, contrast: { text }, ...(primary ? { palette: { primary, danger: primary } } : {}) }),
  }))));

const isHex = (value: string | undefined): boolean => value === undefined || HEX.test(value);
const strays = (palette: object): string[] =>
  Object.entries(palette).flatMap(([name, role]: [string, unknown]) => {
    if (!isRole(role)) return [];
    const read = (from: Partial<SolidShades> | undefined, where: string): string[] => [
      ...SHADES.flatMap((key) => (isHex(from?.[key]) ? [] : [`${where}.${key} ${from?.[key]}`])),
      ...(INK.test(from?.contrastText ?? '#fff') ? [] : [`${where}.contrastText ${from?.contrastText}`]),
    ];
    return [...read(role, name), ...read(role.declared, `${name}.declared`), ...read(role.declared?.to, `${name}.to`)];
  });

const onCard = (ui: UiTheme): UiTheme => {
  const { rest, hover } = cardGradient(ui, [ui.palette.primary, ui.palette.secondary], false);
  return surfaceTheme(ui, [...rest, ...hover], [...rest, ...rest]) as unknown as UiTheme;
};

describe('a role typed as hex leaves the theme as hex', () => {
  it.each(themes)('$name: the native theme', ({ ui }) => {
    expect(strays(ui.palette)).toEqual([]);
  });

  it.each(themes)('$name: the MUI theme', ({ ui }) => {
    expect(strays(createTheme(muiThemeOptionsFrom(ui)).palette)).toEqual([]);
  });

  it.each(themes)('$name: handed down by a gradient Card, and calculated on it', ({ ui }) => {
    const handed = onCard(ui);
    expect(strays(handed.palette)).toEqual([]);
    expect(strays(onGrounds(handed).palette)).toEqual([]);
  });

  it('keeps the form a host typed when it is not hex', () => {
    expect(inFormOf('rgb(1, 2, 3)', 'rgb(4, 5, 6)')).toBe('rgb(4, 5, 6)');
    expect(inFormOf('hsl(210, 50%, 40%)', 'hsl(210, 50%, 30%)')).toBe('hsl(210, 50%, 30%)');
    expect(inFormOf('#010203', 'rgba(4, 5, 6, 0.4)')).toBe('rgba(4, 5, 6, 0.4)');
    expect(inFormOf('#010203', 'rgb(4, 15, 255)')).toBe('#040fff');
  });
});
