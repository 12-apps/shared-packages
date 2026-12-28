import { resolveContrast, type UiContrast, type UiContrastOptions } from '../contrast.core';
import { paletteRole } from '../palette-role';
import { createUiTheme, DEFAULT_BRAND, type UiPaletteSeed, type UiTheme, type UiThemeOptions } from '../theme';

const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;

/** A theme whose roles are calculated from the contrast it states: `createUiTheme` with every role taken through `paletteRole`. */
export const heldTheme = ({ contrast, ...options }: UiThemeOptions & { contrast?: UiContrastOptions } = {}): UiTheme & { contrast: UiContrast } => {
  const theme = createUiTheme(options);
  const numbers = resolveContrast(contrast);
  const { background } = theme.palette;
  const seeds: Partial<Record<(typeof ROLES)[number], UiPaletteSeed>> = { ...DEFAULT_BRAND[theme.mode], ...options.palette };
  const palette = { ...theme.palette };
  for (const key of ROLES) palette[key] = paletteRole(seeds[key] ?? theme.palette[key], numbers, background.default, background.paper);
  return { ...theme, contrast: numbers, palette };
};
