import type { Insets, TextStyle, ViewStyle } from 'react-native';

import { CREATABLE_SELECT, FIELD_BUTTONS } from './CreatableSelect.metrics';
import { TAP_FLOOR_PX, tapReach } from '../../../platform/tap-reach';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { SELECT_ICON } from '../Select/Select.metrics';

/** A row's words. The row itself gives the first step of the inset. */
export function rowLabelStyle(theme: UiTheme, depth: number): TextStyle {
  return {
    ...muiTypeStyle(theme, 'body1'),
    color: theme.palette.text.primary,
    marginLeft: CREATABLE_SELECT.rowStep * depth,
    flexShrink: 1,
    // In a browser a flex item is never narrower than its longest word, unless it is told so.
    minWidth: 0,
  };
}

/** The clear button and the arrow: MUI's boxes, which pull the field's own padding back in. */
export const buttonsStyle: ViewStyle = { flexDirection: 'row', alignItems: 'center', marginRight: FIELD_BUTTONS.pullRight };

export const buttonStyle: ViewStyle = {
  width: FIELD_BUTTONS.size,
  height: FIELD_BUTTONS.size,
  alignItems: 'center',
  justifyContent: 'center',
};

/** The two touch areas meet between the buttons and never overlap. */
const upAndDown = tapReach(FIELD_BUTTONS.size);
const outwards = TAP_FLOOR_PX - FIELD_BUTTONS.size;
export const CLEAR_REACH: Insets = { top: upAndDown, bottom: upAndDown, left: outwards, right: 0 };
export const ARROW_REACH: Insets = { top: upAndDown, bottom: upAndDown, left: 0, right: outwards };

export function arrowStyle(open: boolean): ViewStyle {
  return { ...buttonStyle, transform: [{ rotate: open ? `${SELECT_ICON.openRotateDeg}deg` : '0deg' }] };
}
