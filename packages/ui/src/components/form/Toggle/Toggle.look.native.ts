/**
 * The paint of the native `Toggle`, read from the web's styles (`Toggle.styles`)
 * as plain values. Every ink holds 4.5:1 on what it is painted over, all but
 * the primary token's own pair (white on it, or it on the bare page); the
 * differences from the web are in `NATIVE-NOTES.md`.
 */
import type { TextStyle, ViewStyle } from 'react-native';

import {
  TOGGLE_FONT_WEIGHT,
  TOGGLE_OUTLINE_BORDER_PX,
  TOGGLE_SELECTED_SHADOW,
  TOGGLE_SIZES,
  TOGGLE_SOFT_WASH,
} from './Toggle.metrics';
import { alpha, blend } from '../../../tokens/color';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { FIELD_BORDER_WIDTH, fieldHeightPx } from '../../../tokens/field-height.core';
import { holdContrast, pageGrounds, paintedOver } from '../../../tokens/hold-contrast';
import { tintOf } from '../../../tokens/hover-fill';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import { LABEL_MIN_CONTRAST } from '../Button/Button.hover';
import { fieldDisabledOf } from '../ToggleGroup/ToggleGroup.tones';

export interface ToggleState {
  variant: 'default' | 'outline' | 'soft';
  color: ColorValue;
  selected: boolean;
  disabled: boolean;
}

export interface TogglePaint {
  frame: ViewStyle;
  ink: string;
}

/** The web's `getColorFromTheme`: `neutral` is its grey 700 under white. */
export function togglePalette(theme: UiTheme, color: ColorValue): UiPaletteColor {
  if (color !== 'neutral') return theme.palette[color] ?? theme.palette.primary;
  const { grey } = theme.palette;
  return { main: grey[700], dark: grey[800], light: grey[500], contrastText: ABSOLUTE_INK.white };
}

/** `ink` where it reads on every ground, else stepped until it does; the primary token is the brand's own. */
function readable(ink: string, grounds: readonly string[], color: ColorValue): string {
  return color === 'primary' ? ink : holdContrast(ink, grounds, LABEL_MIN_CONTRAST, ABSOLUTE_INK);
}

/** The page and the paper a see-through toggle may stand on, each under the soft wash when there is one. */
function seeThroughGrounds(theme: UiTheme, main: string, wash: number): string[] {
  const { default: page, paper } = theme.palette.background;
  return [page, paper].map((surface) => blend(surface, main, wash));
}

/** A soft ink stands on a wash the toggle paints itself, so it is held for every colour, `primary` too. */
function softInk(theme: UiTheme, tone: UiPaletteColor, wash: number): string {
  return holdContrast(tone.main, seeThroughGrounds(theme, tintOf(tone), wash), theme.contrast.text, ABSOLUTE_INK);
}

function selectedPaint(theme: UiTheme, state: ToggleState, tone: UiPaletteColor): TogglePaint {
  const { variant, color } = state;
  if (variant === 'soft') {
    const wash = TOGGLE_SOFT_WASH.selected;
    return {
      frame: { backgroundColor: alpha(tintOf(tone), wash), borderWidth: 0 },
      ink: softInk(theme, tone, wash),
    };
  }
  const { y, blur, alpha: shade } = TOGGLE_SELECTED_SHADOW;
  const lifted = variant === 'default' ? { boxShadow: `0px ${y}px ${blur}px ${alpha(tone.main, shade)}` } : {};
  return {
    frame: {
      backgroundColor: tone.main,
      borderColor: tone.main,
      borderWidth: variant === 'outline' ? TOGGLE_OUTLINE_BORDER_PX : FIELD_BORDER_WIDTH,
      ...lifted,
    },
    ink: color === 'primary' ? tone.contrastText : holdContrast(tone.contrastText, paintedOver([tone.main], pageGrounds(theme)), theme.contrast.text, ABSOLUTE_INK),
  };
}

function restPaint(theme: UiTheme, state: ToggleState, tone: UiPaletteColor): TogglePaint {
  const { variant, color } = state;
  const { divider, background, text } = theme.palette;
  const soft = variant === 'soft';
  const backgroundColor = soft ? alpha(tintOf(tone), TOGGLE_SOFT_WASH.rest) : 'transparent';
  if (variant === 'default') {
    return {
      frame: { backgroundColor, borderWidth: FIELD_BORDER_WIDTH, borderColor: resolveFieldEdge(divider, background.paper) },
      ink: text.primary,
    };
  }
  return {
    frame: soft
      ? { backgroundColor, borderWidth: 0 }
      : { backgroundColor, borderWidth: TOGGLE_OUTLINE_BORDER_PX, borderColor: tone.main },
    ink: soft ? softInk(theme, tone, TOGGLE_SOFT_WASH.rest) : readable(tone.main, seeThroughGrounds(theme, tone.main, 0), color),
  };
}

/** A disabled toggle that is not selected: MUI's hairline, and a muted ink that still reads. */
function disabledPaint(theme: UiTheme, state: ToggleState, tone: UiPaletteColor): TogglePaint {
  const soft = state.variant === 'soft';
  const wash = soft ? TOGGLE_SOFT_WASH.rest : 0;
  return {
    frame: {
      backgroundColor: soft ? alpha(tintOf(tone), wash) : 'transparent',
      borderWidth: FIELD_BORDER_WIDTH,
      borderColor: theme.palette.action.disabledBackground,
    },
    ink: holdContrast(
      fieldDisabledOf(theme.palette).ink,
      seeThroughGrounds(theme, tintOf(tone), wash),
      LABEL_MIN_CONTRAST,
      ABSOLUTE_INK,
    ),
  };
}

/** A selected toggle keeps its look while disabled, as the web's `.Mui-selected` rules win over MUI's disabled ones. */
export function togglePaint(theme: UiTheme, state: ToggleState): TogglePaint {
  const tone = togglePalette(theme, state.color);
  if (state.selected) return selectedPaint(theme, state, tone);
  return state.disabled ? disabledPaint(theme, state, tone) : restPaint(theme, state, tone);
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
