import type { TextStyle } from 'react-native';

import { TABLE_FILTER } from './TableFilter.metrics';
import { useCompact } from '../useCompact/useCompact.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';

/** The web's inherited line height, which every text of the panel is drawn at. */
const LINE_HEIGHT = 1.5;

/** One text of the panel. */
export function filterText(
  theme: UiTheme,
  fontSize: number,
  color: string = theme.palette.text.secondary,
  fontWeight: TextStyle['fontWeight'] = '400',
): TextStyle {
  return { color, fontFamily: theme.typography.fontFamily, fontSize, fontWeight, lineHeight: fontSize * LINE_HEIGHT };
}

/** Bare text a caller puts in a slot, at the size the web inherits. */
export const slotText = (theme: UiTheme): TextStyle =>
  filterText(theme, TABLE_FILTER.dashFont, theme.palette.text.primary);

/** The small label over a field. */
export const fieldLabel = (theme: UiTheme): TextStyle =>
  filterText(theme, TABLE_FILTER.labelFont, theme.palette.text.secondary, '500');

/** Whether the panel covers the list (a window under the theme's `sm`) instead of standing beside it. */
export function useCovering(): boolean {
  return useCompact(useUiTheme().breakpoints.sm);
}
