import type { Insets, TextStyle, ViewStyle } from 'react-native';

import type { SwitchBaseProps } from './Switch.base';
import {
  DISABLED,
  IOS_THUMB_SHADOW,
  MUI_SHADOWS,
  NEUTRAL_CONTRAST,
  RESTING_THUMB,
  NEUTRAL_FALLBACK,
  NEUTRAL_GREY,
  SWITCH_BLACK,
  SWITCH_DESCRIPTION,
  SWITCH_GLASS,
  SWITCH_GLOW,
  SWITCH_GRADIENT,
  SWITCH_HELPER,
  SWITCH_LABEL,
  THUMB_ELEVATION,
  TRACK_RADIUS,
  thumbRadius,
  trackColor,
  type SwitchGeometry,
  type SwitchLook,
} from './Switch.metrics';
import { tapReach } from '../../../platform/tap-reach';
import { alpha } from '../../../tokens/color';
import { type Glass, glassOf, inkOnGlass } from '../../../tokens/glass';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { inkOver } from '../../../tokens/theme';
import type { UiTheme } from '../../../tokens/theme';
import type { ColorValue } from '../../../tokens/vocabulary';
import { wordHere } from '../../../tokens/words-on-fill';

/**
 * WHAT A NATIVE `Switch` PAINTS.
 *
 * The web hands MUI's `Switch` a style object and MUI draws the track and the
 * thumb; React Native has no such control at this size, so the native half
 * draws both itself — from this file, off the same table.
 */
export interface SwitchPalette {
  main: string;
  dark: string;
  light: string;
  contrastText: string;
}

export interface SwitchState {
  checked: boolean;
  disabled: boolean;
}

/** The web's `getColorFromTheme`: `danger` is the error palette, `neutral` three greys. */
export function switchPalette(theme: UiTheme, color: ColorValue): SwitchPalette {
  if (color === 'neutral') {
    return {
      main: theme.palette.grey[NEUTRAL_GREY.main] || NEUTRAL_FALLBACK.main,
      dark: theme.palette.grey[NEUTRAL_GREY.dark] || NEUTRAL_FALLBACK.dark,
      light: theme.palette.grey[NEUTRAL_GREY.light] || NEUTRAL_FALLBACK.light,
      contrastText: NEUTRAL_CONTRAST,
    };
  }
  const palette = theme.palette[color];
  return {
    main: palette.main,
    dark: palette.dark,
    light: palette.light,
    contrastText: palette.contrastText || NEUTRAL_CONTRAST,
  };
}

/** `tapSize` on native: the press area reaches it round a smaller control, on each side; the control is drawn as is. */
export function switchTapSlop({ width, height }: SwitchGeometry, tapSize: number | undefined): Insets | undefined {
  if (tapSize === undefined) return undefined;
  const beside = tapReach(width, tapSize);
  const above = tapReach(height, tapSize);
  return { top: above, bottom: above, left: beside, right: beside };
}

/** Which of the switch's own flags change how it paints. */
export type SwitchFlagKeys = 'glow' | 'glass' | 'gradient' | 'loading' | 'pulse';
export type SwitchPaint = Pick<SwitchBaseProps, SwitchFlagKeys>;

/** The paper a glass track lays over what is behind it. */
const trackGlass = (theme: UiTheme): Glass => ({ color: theme.palette.background.paper, share: SWITCH_GLASS.trackAlpha });

/**
 * The bar behind the thumb.
 *
 * `gradient` paints the gradient's FIRST stop flat — React Native core has no
 * gradient fill — and `glass` its paper wash without the blur.
 */
export function trackStyle(
  theme: UiTheme,
  paint: SwitchPaint,
  palette: SwitchPalette,
  geometry: SwitchGeometry,
  look: SwitchLook,
  state: SwitchState,
): ViewStyle {
  const base: ViewStyle = {
    ...StyleSheetAbsoluteFill,
    borderRadius: TRACK_RADIUS[look](geometry.height),
    backgroundColor: state.checked
      ? palette.main
      : trackColor({ black: SWITCH_BLACK, disabled: theme.palette.action.disabled }, look),
    opacity: disabledTrackOpacity(state),
  };

  if (paint.glass) {
    return {
      ...base,
      backgroundColor: glassOf(trackGlass(theme)),
      borderWidth: 1,
      borderColor: alpha(theme.palette.divider, SWITCH_GLASS.borderAlpha),
    };
  }
  if (paint.gradient) {
    return { ...base, backgroundColor: gradientFirstStop(palette, state.checked) };
  }
  if (paint.glow && state.checked) {
    return {
      ...base,
      boxShadow: `0 0 ${SWITCH_GLOW.blur}px ${alpha(palette.main, SWITCH_GLOW.alpha)}, inset 0 0 ${SWITCH_GLOW.insetBlur}px ${alpha(palette.main, SWITCH_GLOW.insetAlpha)}`,
    };
  }
  return base;
}

/**
 * The ink on the CHECKED track — the thumb, and the `on` wording (FUT-1924).
 *
 * Both halves of the component had a stated `#fff` here, and the checked track
 * is the one surface a tenant chooses: a pale brand got a white knob on a pale
 * bar, which reads as OFF while it is on.
 *
 * **The fills are THIS renderer's, not the web's, and they differ.** The web
 * paints a real three-stop gradient and hands `checkedInk` all three
 * (`Switch.styles.ts`); React Native has no gradient without a dependency, so
 * `trackStyle` shows `gradientFirstStop` — `palette.light`, FLAT — and
 * `NATIVE-NOTES.md` records that as a known divergence. Passing the web's set
 * here would judge the ink against two fills native never draws, and the two
 * renderers then disagree on the same palette: measured on `#00897b`, the web
 * answers white and this answered dark ink, because `main` and `dark` were in
 * the list and only `light` is on screen.
 *
 * So the gradient case is ONE fill, which is the one it paints. `glass` paints no brand at all, only a
 * wash of the paper, so what is written on it is in the ink of the page, held on what shows through the wash.
 */
export function checkedInk(theme: UiTheme, paint: SwitchPaint, palette: SwitchPalette): string {
  if (paint.glass) return inkOnGlass(theme, theme.palette.text.primary, trackGlass(theme), ABSOLUTE_INK);
  const fills = [paint.gradient ? palette.light || palette.main : palette.main];

  return inkOver(fills, palette.contrastText || NEUTRAL_CONTRAST);
}

/** The web's two gradients, at the stop a flat fill can show. */
function gradientFirstStop(palette: SwitchPalette, checked: boolean): string {
  if (checked) return palette.light || palette.main;
  return alpha(palette.light || palette.main, SWITCH_GRADIENT.resting.lightAlpha);
}

const disabledTrackOpacity = (state: SwitchState): number => {
  if (!state.disabled) return 1;
  return state.checked ? DISABLED.checkedTrackOpacity : DISABLED.trackOpacity;
};

/** `StyleSheet.absoluteFill`, written out: this file only imports types from React Native. */
const StyleSheetAbsoluteFill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/** Disabled greys out; checked takes the track's ink; resting stays white. */
function thumbFill(
  paint: SwitchPaint,
  palette: SwitchPalette,
  state: SwitchState,
  theme: UiTheme,
): string {
  if (state.disabled) return theme.palette.grey[DISABLED.thumbGrey] ?? RESTING_THUMB;
  return state.checked ? checkedInk(theme, paint, palette) : RESTING_THUMB;
}

/**
 * The knob: round for iOS and the default, squarer for Android and Material.
 * White while resting, the checked track's own ink once on — see
 * {@link RESTING_THUMB} and {@link checkedInk}.
 */
export function thumbStyle(
  theme: UiTheme,
  paint: SwitchPaint,
  palette: SwitchPalette,
  geometry: SwitchGeometry,
  look: SwitchLook,
  state: SwitchState,
): ViewStyle {
  const base: ViewStyle = {
    position: 'absolute',
    width: geometry.thumbSize,
    height: geometry.thumbSize,
    borderRadius: thumbRadius(look, geometry.thumbSize),
    backgroundColor: thumbFill(paint, palette, state, theme),
    boxShadow: look === 'ios' ? IOS_THUMB_SHADOW : (MUI_SHADOWS[THUMB_ELEVATION[look]] ?? 'none'),
    alignItems: 'center',
    justifyContent: 'center',
  };

  if (!paint.glass) return base;
  return {
    ...base,
    backgroundColor: alpha(theme.palette.background.paper, SWITCH_GLASS.thumbAlpha),
    borderWidth: 1,
    borderColor: alpha(theme.palette.divider, SWITCH_GLASS.borderAlpha),
  };
}

/** MUI's `body2` at 500, in the error hue when the row is in error. */
export function labelTextStyle(theme: UiTheme, error: boolean): TextStyle {
  return {
    color: error ? theme.palette.danger.main : wordHere(theme, 'primary'),
    fontFamily: theme.typography.fontFamily,
    fontSize: SWITCH_LABEL.fontSize,
    lineHeight: SWITCH_LABEL.fontSize * SWITCH_LABEL.lineHeight,
    fontWeight: String(SWITCH_LABEL.fontWeight) as TextStyle['fontWeight'],
  };
}

/** MUI's `caption`, 4px under the label. */
export function descriptionTextStyle(theme: UiTheme, error: boolean): TextStyle {
  return {
    color: error ? theme.palette.danger.main : wordHere(theme, 'secondary'),
    fontFamily: theme.typography.fontFamily,
    fontSize: SWITCH_DESCRIPTION.fontSize,
    lineHeight: SWITCH_DESCRIPTION.fontSize * SWITCH_DESCRIPTION.lineHeight,
    marginTop: theme.spacing(SWITCH_DESCRIPTION.marginTopUnits),
  };
}

/** `FormHelperText`, 8px under the whole control. */
export function helperTextStyle(theme: UiTheme, error: boolean): TextStyle {
  return {
    color: error ? theme.palette.danger.main : wordHere(theme, 'secondary'),
    fontFamily: theme.typography.fontFamily,
    fontSize: SWITCH_HELPER.fontSize,
    lineHeight: SWITCH_HELPER.fontSize * SWITCH_HELPER.lineHeight,
    marginTop: theme.spacing(SWITCH_HELPER.marginTopUnits),
  };
}
