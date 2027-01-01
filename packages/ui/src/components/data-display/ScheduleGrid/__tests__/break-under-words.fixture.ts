import { solveBrandPalette } from '../../../../tokens/brand-palette';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { FEW_SEEDS } from '../../../../tokens/__tests__/any-seed';
import type { ScheduleBlockTone } from '../ScheduleGrid.types';

export const TONES: readonly ScheduleBlockTone[] = ['plan', 'onduty', 'late', 'away', 'uncovered'];
/** The tones written in the body ink, which reads on the hatch at the default contrast. */
export const BODY_TONES: readonly ScheduleBlockTone[] = ['plan', 'onduty'];
/** The tones whose ink is calculated for their own fill. */
export const SIGNAL_TONES: readonly ScheduleBlockTone[] = ['late', 'away', 'uncovered'];
export const DEFAULT = { text: 4.5, nonText: 3 };
export const CONTRASTS = [DEFAULT, { text: 4.5, nonText: 4.5 }, { text: 7, nonText: 3 }, { text: 7, nonText: 4.5 }];
export const SPAN = { start: 0.25, end: 0.5 };

/** Themes solved from a few brands, each declaring `contrast`. */
export const solvedThemes = (mode: 'light' | 'dark', contrast: (typeof CONTRASTS)[number]): UiTheme[] =>
  FEW_SEEDS.map((primary, at) =>
    createUiTheme({ mode, contrast, brandPalette: solveBrandPalette({ primary, secondary: FEW_SEEDS[(at + 1) % FEW_SEEDS.length] ?? primary, mode, contrast }) }),
  );

/** A warning as a host types it, with its own ink. */
interface TypedWarning {
  main: string;
  contrastText: string;
}

/** Warnings a host types with their own ink, which reads better on the hatch than on the warning itself, by day and by night. */
export const TYPED_WARNINGS: Record<'light' | 'dark', TypedWarning[]> = {
  light: [{ main: '#ff9800', contrastText: '#4e342e' }, { main: '#f5a623', contrastText: '#5d4037' }],
  dark: [{ main: '#b45309', contrastText: '#ffffff' }, { main: '#a16207', contrastText: '#ffffff' }],
};

/** A theme of a typed palette, which nobody solved. */
export const typedTheme = (mode: 'light' | 'dark', contrast: (typeof CONTRASTS)[number], warning: TypedWarning): UiTheme => createUiTheme({ mode, contrast, palette: { warning } });

/**
 * A theme whose host states its action colours on the theme itself, where nothing holds the stripe against the cell: the
 * hover wash darkens the cell past the stripe, so words with no fill of their own read better on the hatch.
 */
export const heavyCellTheme = (): UiTheme => {
  const theme = createUiTheme({ mode: 'light', contrast: { text: 7, nonText: 3 } });
  return { ...theme, palette: { ...theme.palette, action: { ...theme.palette.action, hover: 'rgba(0, 0, 0, 0.5)', disabled: '#949494' } } };
};

/** Themes nobody solved: of the warnings above, of a few colours under the next one or under white, and of no stated palette. */
export const unsolvedThemes = (mode: 'light' | 'dark', contrast: (typeof CONTRASTS)[number]): UiTheme[] => [
  ...TYPED_WARNINGS[mode].map((warning) => typedTheme(mode, contrast, warning)),
  ...FEW_SEEDS.map((main, at) => typedTheme(mode, contrast, { main, contrastText: (at % 2 === 0 && FEW_SEEDS[at + 1]) || '#ffffff' })),
  createUiTheme({ mode, contrast }),
];

/** Every theme of a contrast: the solved ones, and the ones nobody solved. */
export const themesOf = (mode: 'light' | 'dark', contrast: (typeof CONTRASTS)[number]): UiTheme[] => [...solvedThemes(mode, contrast), ...unsolvedThemes(mode, contrast)];

export const CASES = (['light', 'dark'] as const).flatMap((mode) => CONTRASTS.map((contrast) => ({ mode, contrast, name: `${mode}, text ${contrast.text}, non-text ${contrast.nonText}` })));
