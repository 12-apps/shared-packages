/**
 * The paint of the native `Toggle`, read from the web's styles (`Toggle.styles`)
 * as plain values: both read `tokens/toggle-paint`. The differences from the
 * web are in `NATIVE-NOTES.md`.
 */
import type { TextStyle, ViewStyle } from 'react-native';

import {
  TOGGLE_FONT_WEIGHT,
  TOGGLE_OUTLINE_BORDER_PX,
  TOGGLE_SELECTED_SHADOW,
  TOGGLE_SIZES,
} from './Toggle.metrics';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { FIELD_BORDER_WIDTH, fieldHeightPx } from '../../../tokens/field-height.core';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import { toggleColours, type ToggleColours } from '../../../tokens/toggle-paint';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';

export interface ToggleState {
  variant: 'default' | 'outline' | 'soft';
  color: ColorValue;
  selected: boolean;
  disabled: boolean;
}

export interface TogglePaint {
  frame: ViewStyle;
  ink: string;
  /** Every opaque colour that may lie under what the caller puts inside. */
  stands: readonly string[];
}

/** The web's `getColorFromTheme`: `neutral` is its grey 700 under white. */
export function togglePalette(theme: UiTheme, color: ColorValue): UiPaletteColor {
  if (color !== 'neutral') return theme.palette[color] ?? theme.palette.primary;
  const { grey } = theme.palette;
  return { main: grey[700], dark: grey[800], light: grey[500], contrastText: ABSOLUTE_INK.white };
}

function selectedFrame(variant: ToggleState['variant'], { chosen, chosenEdge, halo }: ToggleColours): ViewStyle {
  if (variant === 'soft') return { backgroundColor: chosen.ground, borderWidth: 0 };
  const { y, blur } = TOGGLE_SELECTED_SHADOW;
  return {
    backgroundColor: chosen.ground,
    borderColor: chosenEdge,
    borderWidth: variant === 'outline' ? TOGGLE_OUTLINE_BORDER_PX : FIELD_BORDER_WIDTH,
    ...(variant === 'default' ? { boxShadow: `0px ${y}px ${blur}px ${halo.chosen}` } : {}),
  };
}

function restFrame(theme: UiTheme, { variant, disabled }: ToggleState, { rest, edge }: ToggleColours): ViewStyle {
  const { divider, background, action } = theme.palette;
  const backgroundColor = rest.ground;
  // Off, every variant takes MUI's hairline.
  if (disabled) return { backgroundColor, borderWidth: FIELD_BORDER_WIDTH, borderColor: action.disabledBackground };
  if (variant === 'soft') return { backgroundColor, borderWidth: 0 };
  return variant === 'outline'
    ? { backgroundColor, borderWidth: TOGGLE_OUTLINE_BORDER_PX, borderColor: edge }
    : { backgroundColor, borderWidth: FIELD_BORDER_WIDTH, borderColor: resolveFieldEdge(divider, background.paper) };
}

/** A selected toggle keeps its fill while disabled, as the web's `.Mui-selected` rules win over MUI's disabled ones; its label goes quiet. */
export function togglePaint(theme: UiTheme, state: ToggleState): TogglePaint {
  const { variant, color, selected, disabled } = state;
  const colours = toggleColours(theme, { variant, color, role: togglePalette(theme, color) });
  return selected
    ? { frame: selectedFrame(variant, colours), ink: disabled ? colours.chosenOff : colours.chosen.ink, stands: colours.stands.chosen }
    : { frame: restFrame(theme, state, colours), ink: disabled ? colours.off : colours.rest.ink, stands: colours.stands.rest };
}

export function toggleFrame(theme: UiTheme, size: SizeValue, fullWidth: boolean): ViewStyle {
  return {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: fullWidth ? 'stretch' : 'flex-start',
    ...(fullWidth ? { width: '100%' } : {}),
    // A React Native row does not shrink its children: without this a long label pushes past the screen.
    flexShrink: 1,
    maxWidth: '100%',
    minHeight: fieldHeightPx(theme.fieldHeight, size),
    paddingHorizontal: TOGGLE_SIZES[size].paddingPx[1],
    borderRadius: theme.radius.field,
  };
}

export function toggleLabel(theme: UiTheme, size: SizeValue, ink: string): TextStyle {
  return {
    flexShrink: 1,
    textAlign: 'center',
    fontSize: TOGGLE_SIZES[size].fontPx,
    fontWeight: String(TOGGLE_FONT_WEIGHT) as TextStyle['fontWeight'],
    fontFamily: theme.typography.fontFamily,
    color: ink,
  };
}
