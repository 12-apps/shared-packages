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

/** Every theme of a contrast: the solved ones, and the one of a palette nobody solved. */
export const themesOf = (mode: 'light' | 'dark', contrast: (typeof CONTRASTS)[number]): UiTheme[] => [...solvedThemes(mode, contrast), createUiTheme({ mode, contrast })];

export const CASES = (['light', 'dark'] as const).flatMap((mode) => CONTRASTS.map((contrast) => ({ mode, contrast, name: `${mode}, text ${contrast.text}, non-text ${contrast.nonText}` })));
