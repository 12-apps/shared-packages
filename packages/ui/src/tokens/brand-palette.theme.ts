import { minContrast } from './brand-palette.math';
import { LIGHT_TEXT_PRIMARY } from './ink-over';
import type { BrandPalette, BrandPaletteRole, StatusPaletteRole } from './brand-palette.types';
import type { UiPalette, UiPaletteColor } from './theme';

/**
 * A SOLVED PALETTE IN THE WORDS OF A THEME: what `createUiTheme({ brandPalette })` copies as it is.
 *
 * It is made here, by whoever solves, so that a page that solves nothing pays for none of it. Each role carries itself
 * as `declared`, marked solved at the theme's number: the package then paints it and calculates nothing
 * (`./declared-role`), for as long as the role still paints the colours it was solved with.
 */

const solvedRole = (
  { main, contrastText, dark, light, ...own }: BrandPaletteRole | StatusPaletteRole,
  { exact, solvedAt }: { exact: true | 'solved'; solvedAt: number },
  { ink, outline }: { ink: string; outline: string | null },
): UiPaletteColor => {
  const to = { main, contrastText, light, dark, hover: dark };
  return { ...own, ...to, ink, outline, declared: { main, contrastText, light, dark, inkStated: true, exact, solvedAt, to } };
};

export function uiPaletteOf(palette: Omit<BrandPalette, 'uiPalette' | 'belowDeclared'>): UiPalette {
  const { mode, contrast, primary, secondary, success, warning, error, info, ...rest } = palette;
  const { background, grey } = rest;
  const brand = (role: BrandPaletteRole): UiPaletteColor =>
    solvedRole(role, { exact: true, solvedAt: contrast.brand }, { ink: role.text, outline: role.outline });
  const status = (role: StatusPaletteRole): UiPaletteColor =>
    solvedRole(role, { exact: 'solved', solvedAt: contrast.brand }, { ink: role.main, outline: minContrast(role.main, [background.default, background.paper]) >= contrast.nonText ? null : role.border });
  return {
    ...rest,
    mode,
    primary: brand(primary),
    secondary: brand(secondary),
    success: status(success),
    warning: status(warning),
    info: status(info),
    danger: status(error),
    neutral: { main: grey[600], light: grey[400], dark: grey[800], contrastText: LIGHT_TEXT_PRIMARY },
  };
}
