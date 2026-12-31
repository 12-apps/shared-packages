import type { Insets, TextStyle, ViewStyle } from 'react-native';

import type { SwitchBaseProps } from './Switch.base';
import {
  DISABLED,
  MUI_SHADOWS,
  SWITCH_DESCRIPTION,
  SWITCH_GLOW,
  SWITCH_HELPER,
  SWITCH_LABEL,
  THUMB_ELEVATION,
  TRACK_RADIUS,
  iosThumbShadow,
  thumbRadius,
  type SwitchGeometry,
  type SwitchLook,
} from './Switch.metrics';
import { tapReach } from '../../../platform/tap-reach';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import type { ControlRole } from '../../../tokens/toggle-paint';
import { controlWord } from '../../../tokens/control-word';
import { neutralTones } from '../../../tokens/neutral-tones';
import { type SwitchColours, switchColours } from '../../../tokens/switch-paint';
import type { UiTheme } from '../../../tokens/theme';
import type { ColorValue } from '../../../tokens/vocabulary';

/**
 * WHAT A NATIVE `Switch` PAINTS.
 *
 * The web hands MUI's `Switch` a style object and MUI draws the track and the
 * thumb; React Native has no such control at this size, so the native half
 * draws both itself — from this file, off the same table.
 */
export interface SwitchState {
  checked: boolean;
  disabled: boolean;
}

/** `neutral` is the controls' greys, and a name the theme does not know its `primary`. */
function roleOf({ palette }: UiTheme, color: ColorValue): ControlRole {
  if (color !== 'neutral') return palette[color] ? { color, role: palette[color] } : { color: 'primary', role: palette.primary };
  const { grey } = palette;
  return { color, role: { main: grey[700], dark: grey[800], light: grey[500], contrastText: ABSOLUTE_INK.white } };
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

/** Every colour of the switch, off and on: `gradient` is its first stop flat, and `glass` keeps no brand under its paper. */
export const switchLook = (theme: UiTheme, { glass, gradient, color }: SwitchPaint & { color: ColorValue }, look: SwitchLook): SwitchColours =>
  switchColours(theme, { ...roleOf(theme, color), look, glass, gradient: gradient && !glass, flat: { offThumb: neutralTones(theme).surface } });

/** The ink of every word and icon on the track. */
export const trackInk = (colours: SwitchColours, { checked, disabled }: SwitchState): string => {
  const { ink, off } = stateIn(colours, checked);
  return disabled ? off.ink : ink;
};

/** What the turning ring inside the thumb is drawn in. */
export const spinnerInk = (colours: SwitchColours, checked: boolean): string => stateIn(colours, checked).spinner;

const stateIn = (colours: SwitchColours, checked: boolean): SwitchColours['rest'] => (checked ? colours.checked : colours.rest);

/**
 * The bar behind the thumb.
 *
 * `gradient` paints the gradient's FIRST stop flat — React Native core has no
 * gradient fill — and `glass` its paper wash without the blur.
 */
export function trackStyle(colours: SwitchColours, paint: SwitchPaint, geometry: SwitchGeometry, look: SwitchLook, state: SwitchState): ViewStyle {
  const { pane, halo } = colours;
  const base: ViewStyle = {
    ...StyleSheetAbsoluteFill,
    borderRadius: TRACK_RADIUS[look](geometry.height),
    backgroundColor: stateIn(colours, state.checked).track,
    opacity: disabledTrackOpacity(state),
  };

  if (paint.glass) return { ...base, borderWidth: 1, borderColor: pane };
  if (paint.glow && !paint.gradient && state.checked) {
    return { ...base, boxShadow: `0 0 ${SWITCH_GLOW.blur}px ${halo.glow}, inset 0 0 ${SWITCH_GLOW.insetBlur}px ${halo.inset}` };
  }
  return base;
}

const disabledTrackOpacity = (state: SwitchState): number => {
  if (!state.disabled) return 1;
  return state.checked ? DISABLED.checkedTrackOpacity : DISABLED.trackOpacity;
};

/** `StyleSheet.absoluteFill`, written out: this file only imports types from React Native. */
const StyleSheetAbsoluteFill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/**
 * The knob: round for iOS and the default, squarer for Android and Material. White while off, the checked track's own
 * ink once on, grey while disabled.
 */
export function thumbStyle(colours: SwitchColours, paint: SwitchPaint, geometry: SwitchGeometry, look: SwitchLook, state: SwitchState): ViewStyle {
  const { thumb, off } = stateIn(colours, state.checked);
  const base: ViewStyle = {
    position: 'absolute',
    width: geometry.thumbSize,
    height: geometry.thumbSize,
    borderRadius: thumbRadius(look, geometry.thumbSize),
    backgroundColor: state.disabled ? off.thumb : thumb,
    boxShadow: look === 'ios' ? iosThumbShadow(colours.iosThumb) : (MUI_SHADOWS[THUMB_ELEVATION[look]] ?? 'none'),
    alignItems: 'center',
    justifyContent: 'center',
  };

  return paint.glass ? { ...base, borderWidth: 1, borderColor: colours.pane } : base;
}

/** MUI's `body2` at 500, in the error hue when the row is in error. */
export function labelTextStyle(theme: UiTheme, error: boolean): TextStyle {
  return {
    color: controlWord(theme, error ? 'error' : 'primary'),
    fontFamily: theme.typography.fontFamily,
    fontSize: SWITCH_LABEL.fontSize,
    lineHeight: SWITCH_LABEL.fontSize * SWITCH_LABEL.lineHeight,
    fontWeight: String(SWITCH_LABEL.fontWeight) as TextStyle['fontWeight'],
  };
}

/** MUI's `caption`, 4px under the label. */
export function descriptionTextStyle(theme: UiTheme, error: boolean): TextStyle {
  return {
    color: controlWord(theme, error ? 'error' : 'secondary'),
    fontFamily: theme.typography.fontFamily,
    fontSize: SWITCH_DESCRIPTION.fontSize,
    lineHeight: SWITCH_DESCRIPTION.fontSize * SWITCH_DESCRIPTION.lineHeight,
    marginTop: theme.spacing(SWITCH_DESCRIPTION.marginTopUnits),
  };
}

/** `FormHelperText`, 8px under the whole control. */
export function helperTextStyle(theme: UiTheme, error: boolean): TextStyle {
  return {
    color: controlWord(theme, error ? 'error' : 'secondary'),
    fontFamily: theme.typography.fontFamily,
    fontSize: SWITCH_HELPER.fontSize,
    lineHeight: SWITCH_HELPER.fontSize * SWITCH_HELPER.lineHeight,
    marginTop: theme.spacing(SWITCH_HELPER.marginTopUnits),
  };
}
