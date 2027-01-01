import type { UiPaletteColor } from './theme';
import { roleAsText } from './palette-role';

type TextTheme = Parameters<typeof roleAsText>[0];
type StepRole = Omit<UiPaletteColor, 'hover'>;

/**
 * `role` with a word for a theme that solved none: its dark step on a light page and its light step on a dark one, held at
 * the theme's number for a text, bare and under the hover wash. A solved role is returned as it is.
 */
export const withStepInk = (theme: TextTheme & { palette: { mode?: 'light' | 'dark' } }, role: StepRole): StepRole =>
  role.outline === undefined ? { ...role, declared: undefined, ink: roleAsText(theme, { ...role, main: theme.palette.mode === 'dark' ? role.light : role.dark }) } : role;
