import type { TextStyle, ViewStyle } from 'react-native';

import {
  CHIP_ROW,
  FIELD_LINE,
  INPUT_ROW,
  LEAD_SIZE,
  MESSAGE_ROW,
  PALETTE_CARD,
  QUERY_FONT_SIZE,
  RESULT_ROW,
  ROW_TAP_FLOOR_PX,
  TRAILING_FONT_SIZE,
} from './SearchPalette.metrics';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { selectedWashAlpha } from '../Select/Select.metrics';

/** What a native `SearchPalette` paints: the web card's numbers in the theme's ink. */

export function cardStyle(theme: UiTheme): ViewStyle {
  return {
    width: '100%',
    maxWidth: PALETTE_CARD.maxWidth,
    maxHeight: '100%',
    overflow: 'hidden',
    borderRadius: theme.radius.lg,
    backgroundColor: theme.palette.background.paper,
    boxShadow: ELEVATION_SHADOWS[PALETTE_CARD.elevation],
  };
}

export function inputRowStyle(theme: UiTheme): ViewStyle {
  return {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: theme.spacing(INPUT_ROW.gap),
    paddingHorizontal: theme.spacing(INPUT_ROW.px),
  };
}

const queryType = (theme: UiTheme): TextStyle => {
  const { fontFamily, letterSpacing } = muiTypeStyle(theme, 'body1', QUERY_FONT_SIZE);
  return { fontFamily, letterSpacing, fontSize: QUERY_FONT_SIZE };
};

/** The field carries the row's vertical inset itself, so the whole row takes the tap. */
export function fieldStyle(theme: UiTheme): TextStyle {
  const inset = theme.spacing(INPUT_ROW.py);
  return {
    ...queryType(theme),
    color: theme.palette.text.primary,
    width: '100%',
    height: FIELD_LINE.height + 2 * inset,
    paddingTop: FIELD_LINE.top + inset,
    paddingBottom: FIELD_LINE.bottom + inset,
    paddingHorizontal: 0,
    borderWidth: 0,
    // A browser's own focus ring is `outline-style: auto`, which ignores a
    // width of 0: naming a style is what turns it off, as the web's field does.
    outlineStyle: 'solid',
    outlineWidth: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
  };
}

/**
 * react-native-web draws an ellipsis on every one-line text, `ellipsizeMode`
 * or not, and here it would lie over the typed query. React Native has no such
 * style; a device ignores it and cuts by `ellipsizeMode="clip"`.
 */
const WEB_CUT_WITHOUT_MARK: object = { textOverflow: 'clip' };

export const ghostTextStyle = (theme: UiTheme): TextStyle => ({
  ...queryType(theme),
  color: theme.palette.text.secondary,
  includeFontPadding: false,
  ...WEB_CUT_WITHOUT_MARK,
});

export function chipRowStyle(theme: UiTheme): ViewStyle {
  return {
    flexDirection: 'row',
    flexWrap: 'wrap',
    flexShrink: 0,
    gap: theme.spacing(CHIP_ROW.gap),
    paddingHorizontal: theme.spacing(CHIP_ROW.px),
    paddingBottom: theme.spacing(CHIP_ROW.pb),
    borderBottomWidth: 1,
    borderBottomColor: theme.palette.divider,
  };
}

/** A result or the footer. The active one wears the wash MUI gives a selected item. */
export function rowStyle(theme: UiTheme, active: boolean): ViewStyle {
  return {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: ROW_TAP_FLOOR_PX,
    gap: theme.spacing(RESULT_ROW.gap),
    paddingHorizontal: theme.spacing(RESULT_ROW.px),
    paddingVertical: theme.spacing(RESULT_ROW.py),
    backgroundColor: active ? alpha(tintOf(theme.palette.primary), selectedWashAlpha(theme)) : undefined,
  };
}

export const footerEdgeStyle = (theme: UiTheme): ViewStyle => ({
  borderTopWidth: 1,
  borderTopColor: theme.palette.divider,
});

export const messageRowStyle = (theme: UiTheme): ViewStyle => ({
  paddingHorizontal: theme.spacing(MESSAGE_ROW.px),
  paddingVertical: theme.spacing(MESSAGE_ROW.py),
});

export const iconLeadStyle: ViewStyle = {
  width: LEAD_SIZE,
  flexDirection: 'row',
  justifyContent: 'center',
  flexShrink: 0,
};

export const primaryTextStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body2'),
  color: theme.palette.text.primary,
});

export const quietTextStyle = (theme: UiTheme, variant: 'body2' | 'caption'): TextStyle => ({
  ...muiTypeStyle(theme, variant),
  color: theme.palette.text.secondary,
});

/** The web sets only a size and a colour here; the line comes from the page's `body1`. */
export const trailingTextStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body1', TRAILING_FONT_SIZE),
  color: theme.palette.text.secondary,
});
