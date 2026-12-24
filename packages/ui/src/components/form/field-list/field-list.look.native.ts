import type { TextStyle, ViewStyle } from 'react-native';

import { FIELD_LIST } from './field-list.metrics';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { alpha, blend } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { WHITE } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { POPOVER_DARK_LIFT } from '../../data-display/Popover/Popover.metrics';
import { selectedWashAlpha } from '../Select/Select.metrics';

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

/** MUI's wash behind the option that is the value, and what the cursor adds to it. */
function chosenWash(theme: UiTheme, washed: boolean): string {
  const lift = washed ? FIELD_LIST.chosenLift[theme.mode] : 0;
  return alpha(tintOf(theme.palette.primary), selectedWashAlpha(theme) + lift);
}

/** A row that can be picked, which is never shorter than a finger needs: the next row leaves no room to reach past it. */
export function optionStyle(theme: UiTheme, state: { washed: boolean; chosen: boolean; disabled: boolean }): ViewStyle {
  const chosen = state.chosen ? { backgroundColor: chosenWash(theme, state.washed) } : null;
  return { ...rowStyle(theme, state), ...chosen, minHeight: TAP_FLOOR_PX };
}

export function messageTextStyle(theme: UiTheme): TextStyle {
  // In a browser a flex item is never narrower than its longest word, unless it is told so.
  return { ...muiTypeStyle(theme, 'body2'), color: theme.palette.text.secondary, flexShrink: 1, minWidth: 0 };
}
