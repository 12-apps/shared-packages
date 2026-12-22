import type { TextStyle, ViewStyle } from 'react-native';

import { AUTOCOMPLETE_GAP_UNITS, GHOST_TEXT, MATCH_WEIGHT } from './Autocomplete.metrics';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { INPUT_FONT_SIZE, INPUT_LINE_HEIGHT } from '../Input/Input.metrics';

/** MUI's `ListItemText`: its margin over and under one line, and two. */
const ROW_TEXT_MARGIN = { one: 4, two: 6 } as const;

export function chipsStyle(theme: UiTheme): ViewStyle {
  return {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing(AUTOCOMPLETE_GAP_UNITS.chips),
    marginBottom: theme.spacing(AUTOCOMPLETE_GAP_UNITS.underChips),
  };
}

export function ghostTextStyle(theme: UiTheme): TextStyle {
  return {
    fontFamily: theme.typography.fontFamily,
    fontSize: INPUT_FONT_SIZE,
    lineHeight: INPUT_LINE_HEIGHT,
    color: theme.palette.text.secondary,
    opacity: GHOST_TEXT.opacity,
    includeFontPadding: false,
  };
}

/** Over the field's own text, which an adornment moves; over its padding until that is known. */
export function ghostPlaceStyle(text: { x: number; width: number } | null): ViewStyle {
  const across: ViewStyle = text === null ? { left: GHOST_TEXT.left, right: GHOST_TEXT.left } : { left: text.x, width: text.width };
  return { position: 'absolute', top: 0, bottom: 0, ...across };
}

export function suggestionStyle(theme: UiTheme): ViewStyle {
  return { flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing(AUTOCOMPLETE_GAP_UNITS.row) };
}

export function suggestionTextStyle(described: boolean): ViewStyle {
  return { flex: 1, minWidth: 0, marginVertical: described ? ROW_TEXT_MARGIN.two : ROW_TEXT_MARGIN.one };
}

export function suggestionLabelStyle(theme: UiTheme): TextStyle {
  return { ...muiTypeStyle(theme, 'body2'), color: theme.palette.text.primary };
}

export function suggestionDescriptionStyle(theme: UiTheme): TextStyle {
  return { ...muiTypeStyle(theme, 'body2'), color: theme.palette.text.secondary };
}

export const matchStyle: TextStyle = { fontWeight: MATCH_WEIGHT };
