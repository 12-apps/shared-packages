import type { TextStyle, ViewStyle } from 'react-native';

import { FIELD_LIST } from './field-list.metrics';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { blend } from '../../../tokens/color';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { WHITE } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { POPOVER_DARK_LIFT } from '../../data-display/Popover/Popover.metrics';

/** What MUI's `List` and dense `ListItem` are drawn with. */
const LIST_PADDING = 8;
const ROW_PADDING = { vertical: 4, horizontal: 16 } as const;
const DISABLED_OPACITY = 0.38;

/** The paper: MUI's own at elevation 8, which a dark theme also lightens. */
export function paperStyle(theme: UiTheme): ViewStyle {
  const { paper } = theme.palette.background;
  return {
    backgroundColor: theme.mode === 'dark' ? blend(paper, WHITE, POPOVER_DARK_LIFT) : paper,
    borderRadius: theme.radius.md,
    boxShadow: ELEVATION_SHADOWS[FIELD_LIST.elevation],
  };
}

export const listContentStyle: ViewStyle = { paddingVertical: LIST_PADDING };

export function rowStyle(theme: UiTheme, state: { washed: boolean; disabled: boolean }): ViewStyle {
  return {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing(FIELD_LIST.gapUnits),
    paddingVertical: ROW_PADDING.vertical,
    paddingHorizontal: ROW_PADDING.horizontal,
    backgroundColor: state.washed ? theme.palette.action.hover : 'transparent',
    opacity: state.disabled ? DISABLED_OPACITY : 1,
  };
}

/** A row that can be picked, which is never shorter than a finger needs: the next row leaves no room to reach past it. */
export function optionStyle(theme: UiTheme, state: { washed: boolean; disabled: boolean }): ViewStyle {
  return { ...rowStyle(theme, state), minHeight: TAP_FLOOR_PX };
}

export function messageTextStyle(theme: UiTheme): TextStyle {
  return { ...muiTypeStyle(theme, 'body2'), color: theme.palette.text.secondary, flexShrink: 1 };
}
