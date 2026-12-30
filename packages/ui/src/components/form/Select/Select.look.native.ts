import type { TextStyle, ViewStyle } from 'react-native';

import {
  MUI_MENU_SHADOW,
  SELECT_DISPLAY_MIN_HEIGHT,
  SELECT_ICON,
  SELECT_ICON_GAP,
  SELECT_MENU,
  inputVariantFor,
  selectedWashAlpha,
} from './Select.metrics';
import type { SelectVariant } from './Select.base';
import { INPUT_FONT_SIZE, INPUT_LINE_HEIGHT } from '../Input/Input.metrics';
import { disabledMark, fieldLook, fieldPaints, horizontalBorderInset, type FieldState } from '../Input/Input.look.native';
import { iconOnPaint } from '../../../tokens/painted-ground';
import { roleWash } from '../../../tokens/role-paint';
import type { UiTheme } from '../../../tokens/theme';
import type { SizeValue } from '../../../tokens/vocabulary';

/**
 * WHAT A NATIVE `Select` PAINTS.
 *
 * The box is the `Input`'s box: a select on the web is an `OutlinedInput` with
 * a display slot where the value would be typed, so `fieldLook` decides the
 * fill, the edges and the inset, and this file only says what a select adds —
 * room for the arrow, and the list under it.
 */
export interface SelectLook {
  box: ViewStyle;
  display: TextStyle;
  /** The arrow's ink. */
  icon: string;
  iconGap: number;
}

/** A padding `fieldLook` wrote, always a number of px. */
const inset = (padding: TextStyle['paddingTop']): number => (typeof padding === 'number' ? padding : 0);

export function selectLook(
  theme: UiTheme,
  variant: SelectVariant,
  size: SizeValue,
  state: FieldState,
): SelectLook {
  const inputVariant = inputVariantFor(variant);
  const look = fieldLook(theme, inputVariant, size, state);
  const edge = horizontalBorderInset(inputVariant, state.focused);

  return {
    box: {
      ...look.box,
      // MUI's arrow is absolute at `right: 7`; laid out in flow it takes the
      // row's right inset instead, and {@link SELECT_ICON_GAP} makes up the
      // difference so the value still stops 32px from the edge.
      paddingRight: SELECT_ICON.right - edge,
    },
    display: {
      ...look.value,
      // React Native's `minHeight` counts the padding, which MUI's floor does
      // not: without it, a field with nothing chosen is shorter than a chosen one.
      minHeight: SELECT_DISPLAY_MIN_HEIGHT + inset(look.value.paddingTop) + inset(look.value.paddingBottom),
      fontSize: INPUT_FONT_SIZE,
      lineHeight: INPUT_LINE_HEIGHT,
    },
    icon: state.disabled ? disabledMark(theme, inputVariant, theme.palette.action.disabled) : iconOnPaint(theme, theme.palette.action.active, fieldPaints(theme, inputVariant)),
    iconGap: SELECT_ICON_GAP,
  };
}

/** The option list's paper: MUI's `Menu`, at elevation 8 on the theme's radius. */
export function menuStyle(theme: UiTheme, maxHeight: number): ViewStyle {
  return {
    maxHeight,
    paddingVertical: SELECT_MENU.listPaddingVertical,
    backgroundColor: theme.palette.background.paper,
    borderRadius: theme.radius.md,
    boxShadow: MUI_MENU_SHADOW,
  };
}

/** One `MenuItem`: 48px tall at least, 6px by 16px of padding, washed when selected. */
export function optionStyle(theme: UiTheme, selected: boolean, disabled: boolean, touchRow: boolean): ViewStyle {
  return {
    minHeight: touchRow ? SELECT_MENU.touchRowMinHeight : SELECT_MENU.itemMinHeight,
    justifyContent: 'center',
    paddingVertical: SELECT_MENU.itemPaddingVertical,
    paddingHorizontal: SELECT_MENU.itemPaddingHorizontal,
    backgroundColor: selected
      ? roleWash(theme.palette.primary, selectedWashAlpha(theme))
      : 'transparent',
    opacity: disabled ? SELECT_MENU.disabledOpacity : 1,
  };
}

/** A `MenuItem`'s label: MUI's `body1`, the same type the display slot sets. */
export function optionTextStyle(theme: UiTheme): TextStyle {
  return {
    color: theme.palette.text.primary,
    fontFamily: theme.typography.fontFamily,
    fontSize: INPUT_FONT_SIZE,
    lineHeight: INPUT_LINE_HEIGHT,
  };
}

/** `tickChosen`: the label takes the row's room and the tick stands at its end. */
export const TICKED_ROW = {
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start' },
  label: { flexGrow: 1, flexShrink: 1 },
  tick: { paddingLeft: SELECT_MENU.tick.gap, fontWeight: `${SELECT_MENU.tick.weight}` },
} as const satisfies Record<string, ViewStyle | TextStyle>;
