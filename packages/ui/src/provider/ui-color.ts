import type { UiPalette, UiPaletteColor } from '../tokens/theme';

type AccentName = 'primary' | 'secondary' | 'success' | 'warning' | 'info' | 'danger';

/** The part of a `UiPalette` one key can name. MUI's palette has it too, with `danger` as `error`. */
export type UiColorSource = Pick<UiPalette, AccentName | 'text' | 'background' | 'divider'>;

/**
 * One colour of the theme, by its path in `UiTheme.palette`.
 *
 * `neutral`, `action` and `grey` are not here: a screen that needs those is
 * drawing a component, and `useUiTheme()` gives it the whole palette.
 */
export type UiColorKey =
  | `${AccentName}.${keyof UiPaletteColor}`
  | `text.${keyof UiPalette['text']}`
  | `background.${keyof UiPalette['background']}`
  | 'divider';

/** The runtime list, for story controls and exhaustive tests. */
export const UI_COLOR_KEYS = [
  'primary.main', 'primary.light', 'primary.dark', 'primary.contrastText',
  'secondary.main', 'secondary.light', 'secondary.dark', 'secondary.contrastText',
  'success.main', 'success.light', 'success.dark', 'success.contrastText',
  'warning.main', 'warning.light', 'warning.dark', 'warning.contrastText',
  'info.main', 'info.light', 'info.dark', 'info.contrastText',
  'danger.main', 'danger.light', 'danger.dark', 'danger.contrastText',
  'text.primary', 'text.secondary', 'text.disabled',
  'background.default', 'background.paper',
  'divider',
] as const satisfies readonly UiColorKey[];

/** The colour `key` names in `palette`. */
export function uiColorOf(palette: UiColorSource, key: UiColorKey): string {
  if (key === 'divider') return palette.divider;
  // `UiColorKey` is built from these groups and shades, so the path exists.
  const [group, shade] = key.split('.') as [Exclude<keyof UiColorSource, 'divider'>, string];
  return (palette[group] as unknown as Readonly<Record<string, string>>)[shade] as string;
}
