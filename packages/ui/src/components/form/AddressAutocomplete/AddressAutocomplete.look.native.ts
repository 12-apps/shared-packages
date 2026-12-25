import type { TextStyle, ViewStyle } from 'react-native';

import { ADDRESS_OPTION_TEXT, ADDRESS_OPTION_UNITS } from './AddressAutocomplete.metrics';
import { MUI_TYPE } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';

/** What the web's option leaves around a suggestion, and what a row of the native list already does. */
const WEB_ROW_INSET = { vertical: 6, horizontal: 16 } as const;
const LIST_ROW_INSET = { vertical: 4, horizontal: 16 } as const;

/** The pin before a suggestion, and the crosshair in the field, in px. */
export const PIN_SIZE = 20;
export const LOCATE_SIZE = 24;

export function suggestionStyle(theme: UiTheme): ViewStyle {
  const padding = theme.spacing(ADDRESS_OPTION_UNITS.padding);
  return {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing(ADDRESS_OPTION_UNITS.gap),
    paddingVertical: padding + WEB_ROW_INSET.vertical - LIST_ROW_INSET.vertical,
    paddingHorizontal: padding + WEB_ROW_INSET.horizontal - LIST_ROW_INSET.horizontal,
  };
}

export function pinStyle(theme: UiTheme): ViewStyle {
  return { marginTop: theme.spacing(ADDRESS_OPTION_UNITS.overIcon) };
}

/** It may be narrower than its longest word, which then breaks. */
export const suggestionTextStyle: ViewStyle = { flex: 1, minWidth: 0 };

function lineStyle(theme: UiTheme, fontSize: number): TextStyle {
  return { fontFamily: theme.typography.fontFamily, fontSize, lineHeight: fontSize * MUI_TYPE.body1.lineHeight };
}

export function primaryStyle(theme: UiTheme): TextStyle {
  return {
    ...lineStyle(theme, ADDRESS_OPTION_TEXT.primary),
    fontWeight: ADDRESS_OPTION_TEXT.primaryWeight,
    color: theme.palette.text.primary,
    marginBottom: theme.spacing(ADDRESS_OPTION_UNITS.underPrimary),
  };
}

export function secondaryStyle(theme: UiTheme): TextStyle {
  return { ...lineStyle(theme, ADDRESS_OPTION_TEXT.secondary), color: theme.palette.text.secondary };
}

export function alertStyle(theme: UiTheme): ViewStyle {
  return { marginTop: theme.spacing(1) };
}
