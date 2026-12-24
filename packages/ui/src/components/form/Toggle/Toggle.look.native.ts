/**
 * The paint of the native `Toggle`, read from the web's styles (`Toggle.styles`)
 * as plain values. Every ink holds the theme's `contrast.text` on what it is
 * painted over, all but the primary token on the bare page; the differences
 * from the web are in `NATIVE-NOTES.md`.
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
import { controlEdge } from '../../../tokens/field-edge.core';
import { FIELD_BORDER_WIDTH, fieldHeightPx } from '../../../tokens/field-height.core';
import { holdContrast, pageGrounds, softOnGrounds } from '../../../tokens/hold-contrast';
import { tintOf } from '../../../tokens/declared-role';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { onSurface } from '../../../tokens/page-around';
import { roleOnGrounds, solidRole } from '../../../tokens/palette-role';
import type { Ground } from '../../../tokens/surface-theme';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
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
  return roleOnGrounds(theme, { main: grey[700], dark: grey[800], light: grey[500], contrastText: ABSOLUTE_INK.white });
}

/** `ink` where it reads on every ground, else stepped until it does; the primary token is the brand's own. */
function readable(theme: UiTheme, ink: string, grounds: readonly string[], color: ColorValue): string {
  return color === 'primary' && !theme.heldOn ? ink : holdContrast(ink, grounds, theme.contrast.text, ABSOLUTE_INK);
}

/** What a see-through toggle may stand on, each under the soft wash when there is one. */
function seeThroughGrounds(theme: UiTheme, tone: UiPaletteColor, wash: number): string[] {
  return pageGrounds(theme).map((surface) => blend(surface, tintOf(tone), wash));
}

/** A soft ink stands on a wash the toggle paints itself, so it is held for every colour, `primary` too. */
function softLook(around: UiTheme, tone: UiPaletteColor, share: number): { ground: string; ink: string } {
  const theme = onSurface(around);
  const { heldOn, contrast } = theme;
  const tint = tintOf(tone);
  if (!heldOn) return { ground: alpha(tint, share), ink: holdContrast(tone.main, seeThroughGrounds(theme, tone, share), contrast.text, ABSOLUTE_INK) };
  const { ink, washes } = softOnGrounds(tone.main, tint, [share], theme, contrast.text, ABSOLUTE_INK);
  return { ground: washes.map((wash) => alpha(wash.color, wash.share)).join(), ink };
}

function selectedPaint(theme: UiTheme, state: ToggleState, tone: UiPaletteColor): TogglePaint {
  const { variant } = state;
  if (variant === 'soft') {
    const { ground, ink } = softLook(theme, tone, TOGGLE_SOFT_WASH.selected);
    return { frame: { backgroundColor: ground, borderWidth: 0 }, ink };
  }
  const { main, contrastText } = solidRole(theme, tone);
  const { y, blur, alpha: shade } = TOGGLE_SELECTED_SHADOW;
  const lifted = variant === 'default' ? { boxShadow: `0px ${y}px ${blur}px ${alpha(main, shade)}` } : {};
  return {
    frame: {
      backgroundColor: main,
      borderColor: main,
      borderWidth: variant === 'outline' ? TOGGLE_OUTLINE_BORDER_PX : FIELD_BORDER_WIDTH,
      ...lifted,
    },
    ink: contrastText,
  };
}

/** The ground of what a chosen toggle holds: its fill; null for one that lets the page through. */
export function toggleGround(theme: UiTheme, { variant, color, selected }: ToggleState): Ground | null {
  if (!selected || variant === 'soft') return null;
  const tone = togglePalette(theme, color);
  return { fills: [solidRole(theme, tone).main], typed: [tintOf(tone)] };
}

function restPaint(around: UiTheme, state: ToggleState, tone: UiPaletteColor): TogglePaint {
  const theme = onSurface(around);
  const { variant, color } = state;
  const { text } = theme.palette;
  if (variant === 'soft') {
    const { ground, ink } = softLook(theme, tone, TOGGLE_SOFT_WASH.rest);
    return { frame: { backgroundColor: ground, borderWidth: 0 }, ink };
  }
  const backgroundColor = 'transparent';
  if (variant === 'default') {
    return {
      frame: { backgroundColor, borderWidth: FIELD_BORDER_WIDTH, borderColor: controlEdge(theme, theme.contrast.nonText) },
      ink: text.primary,
    };
  }
  return {
    frame: { backgroundColor, borderWidth: TOGGLE_OUTLINE_BORDER_PX, borderColor: tone.main },
    ink: readable(theme, tone.main, seeThroughGrounds(theme, tone, 0), color),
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
      seeThroughGrounds(theme, tone, wash),
      theme.contrast.text,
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
