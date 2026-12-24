import type { TextStyle, ViewStyle } from 'react-native';

import type { PaginationColor, PaginationVariant } from './Pagination.base';
import {
  DEFAULT_ITEM_RADIUS,
  DOT_ALPHA,
  DOT_SELECTED_SCALE,
  DOT_SIDE,
  MINIMAL_ITEM_PADDING,
  MINIMAL_ITEM_RADIUS,
  MINIMAL_SELECTED,
  MUI_PAGINATION_ITEM,
  PAGINATION_ITEM_SIZE,
  PAGINATION_WEIGHT,
  paginationGap,
  POINTER_WASH,
  ROUNDED_SIDE,
  scaleFor,
  SELECTED_LIFT,
} from './Pagination.metrics';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { solidRole } from '../../../tokens/palette-role';
import { drop } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import type { SizeValue } from '../../../tokens/vocabulary';
import { faintInk } from '../../../tokens/faint-mark';

/** What every item of one pagination shares. */
export interface ItemLook {
  variant: PaginationVariant;
  size: SizeValue;
  color: PaginationColor;
}

/** What one item is at the moment. */
export interface ItemState {
  selected: boolean;
  disabled: boolean;
  pressed: boolean;
}

interface ItemMetrics {
  fontSize: number;
  side: number;
  paddingX: number;
  paddingY: number;
  marginX: number;
}

/** The size's own numbers, or MUI's medium for every size that has none. */
function itemMetrics(theme: UiTheme, size: SizeValue): ItemMetrics {
  const { marginX } = MUI_PAGINATION_ITEM;
  if (size !== 'sm' && size !== 'lg') {
    const { fontSize, side, paddingX } = MUI_PAGINATION_ITEM;
    return { fontSize, side, paddingX, paddingY: 0, marginX: marginX.rest };
  }
  const { fontSize, side, padding } = PAGINATION_ITEM_SIZE[size];
  return {
    fontSize,
    side,
    paddingX: theme.spacing(padding.x),
    paddingY: theme.spacing(padding.y),
    marginX: size === 'sm' ? marginX.small : marginX.rest,
  };
}

/** The row of items: MUI's wrapping `<ul>`. */
export const listStyle = (theme: UiTheme, variant: PaginationVariant): ViewStyle => ({
  flexDirection: 'row',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.spacing(paginationGap(variant)),
});

export const itemMargin = (theme: UiTheme, size: SizeValue): ViewStyle => ({
  marginHorizontal: itemMetrics(theme, size).marginX,
});

/** Half of the empty space around an item, so two neighbours never claim one touch. */
export function itemHitSlop(theme: UiTheme, { variant, size }: ItemLook): { left: number; right: number; top: number; bottom: number } {
  const gap = theme.spacing(paginationGap(variant));
  const x = gap / 2 + itemMetrics(theme, size).marginX;
  return { left: x, right: x, top: gap / 2, bottom: gap / 2 };
}

/** The item's box. Its height is a minimum: a device's larger text grows it. */
function itemShape(theme: UiTheme, { variant, size }: ItemLook): ViewStyle {
  const { side, paddingX, paddingY } = itemMetrics(theme, size);
  const frame: ViewStyle = {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: MUI_PAGINATION_ITEM.borderWidth,
  };
  const border = MUI_PAGINATION_ITEM.borderWidth * 2;
  switch (variant) {
    case 'dots': {
      // A CSS box is never smaller than its padding, which is what sizes the
      // web's dot; the same sum here draws the same dot.
      const dot = scaleFor(size, DOT_SIDE);
      return {
        ...frame,
        width: Math.max(dot, paddingX * 2 + border),
        height: Math.max(dot, paddingY * 2 + border),
        borderRadius: '50%',
      };
    }
    case 'rounded':
      // No padding: the web's fixed width lets a long number spill over it,
      // where React Native would break the number in two.
      return { ...frame, minWidth: scaleFor(size, ROUNDED_SIDE), minHeight: side, borderRadius: '50%' };
    case 'minimal':
      return {
        ...frame,
        minWidth: side,
        minHeight: side,
        paddingHorizontal: theme.spacing(MINIMAL_ITEM_PADDING.x),
        borderRadius: theme.spacing(MINIMAL_ITEM_RADIUS),
      };
    default:
      return {
        ...frame,
        minWidth: side,
        minHeight: side,
        paddingHorizontal: paddingX,
        borderRadius: theme.spacing(DEFAULT_ITEM_RADIUS),
      };
  }
}

const restBorder = (theme: UiTheme): string =>
  faintInk(theme, ({ mode }) => alpha(mode === 'dark' ? '#fff' : '#000', MUI_PAGINATION_ITEM.borderAlpha));

/** `neutral` keeps the plain line, as MUI's `standard` does. */
const selectedBorder = (theme: UiTheme, color: PaginationColor): string =>
  color === 'neutral' ? restBorder(theme) : alpha(theme.palette[color].main, MUI_PAGINATION_ITEM.selectedBorderAlpha);

/** The ground of an item that is not the current page. */
function restGround(theme: UiTheme, variant: PaginationVariant, pressed: boolean): string {
  if (pressed) return faintInk(theme, (palette) => alpha(tintOf(palette.primary), POINTER_WASH[variant]));
  return variant === 'dots' ? faintInk(theme, ({ text }) => alpha(text.secondary, DOT_ALPHA)) : 'transparent';
}

/** How the current page stands out; the fill is `primary` whatever `color` says, as on the web. */
function selectedPaint(theme: UiTheme, variant: PaginationVariant, pressed: boolean): ViewStyle {
  const { primary } = theme.palette;
  if (variant === 'minimal') return { backgroundColor: pressed ? faintInk(theme, (palette) => alpha(tintOf(palette.primary), POINTER_WASH.minimal)) : 'transparent' };
  const { main, hover } = solidRole(theme, primary);
  const backgroundColor = pressed ? hover : main;
  if (variant === 'dots') return { backgroundColor, transform: [{ scale: DOT_SELECTED_SCALE }] };
  const lift = SELECTED_LIFT[variant];
  return {
    backgroundColor,
    boxShadow: drop(lift.offsetY, lift.blur, alpha(main, lift.alpha)),
    ...(lift.scale === 1 ? {} : { transform: [{ scale: lift.scale }] }),
  };
}

/** The pressable item: its box, ground, line and lift. */
export function itemStyle(theme: UiTheme, look: ItemLook, { selected, disabled, pressed }: ItemState): ViewStyle {
  const shape = itemShape(theme, look);
  if (!selected) {
    return {
      ...shape,
      borderColor: restBorder(theme),
      backgroundColor: restGround(theme, look.variant, pressed),
      ...(disabled ? { opacity: MUI_PAGINATION_ITEM.disabledOpacity } : {}),
    };
  }
  const paint = selectedPaint(theme, look.variant, pressed);
  return {
    ...shape,
    borderColor: selectedBorder(theme, look.color),
    ...paint,
    ...(disabled
      ? { borderColor: theme.palette.action.disabledBackground, backgroundColor: theme.palette.action.selected }
      : {}),
  };
}

/** The colour of an item's number, and of its icon. */
export function itemInk(theme: UiTheme, variant: PaginationVariant, { selected, disabled, pressed }: ItemState): string {
  const { palette } = theme;
  if (selected && disabled) return palette.action.disabled;
  if (variant === 'minimal') return selected || pressed ? palette.primary.main : palette.text.secondary;
  return selected ? solidRole(theme, palette.primary).contrastText : palette.text.primary;
}

export function itemTextStyle(theme: UiTheme, { variant, size }: ItemLook, state: ItemState): TextStyle {
  const heavy = variant === 'minimal' && state.selected;
  return {
    ...muiTypeStyle(theme, 'body2', itemMetrics(theme, size).fontSize),
    fontWeight: heavy ? `${MINIMAL_SELECTED.weight}` : `${PAGINATION_WEIGHT}`,
    textAlign: 'center',
    color: itemInk(theme, variant, state),
  };
}

/** An ellipsis: an item's room with no line around it. */
export function ellipsisStyle(theme: UiTheme, { size }: ItemLook, disabled: boolean): ViewStyle {
  const { side, paddingX } = itemMetrics(theme, size);
  return {
    minWidth: side,
    paddingHorizontal: paddingX,
    alignItems: 'center',
    ...(disabled ? { opacity: MUI_PAGINATION_ITEM.disabledOpacity } : {}),
  };
}

/** The short line under the current page of `minimal`. */
export const minimalLineStyle = (theme: UiTheme): ViewStyle => ({
  position: 'absolute',
  bottom: 0,
  alignSelf: 'center',
  width: MINIMAL_SELECTED.line.width,
  height: MINIMAL_SELECTED.line.height,
  borderRadius: MINIMAL_SELECTED.line.radius,
  backgroundColor: theme.palette.primary.main,
});

/** The words beside the control: the select's label and the page info. */
export const asideTextStyle = (theme: UiTheme, fontSize?: number): TextStyle => ({
  ...muiTypeStyle(theme, 'body2', fontSize),
  color: theme.palette.text.secondary,
});
