import { Animated, Easing, type TextStyle, type ViewStyle } from 'react-native';

import type { HoverCardAnimation, HoverCardVariant } from './HoverCard.base';
import {
  BORDER_ALPHA,
  ELEVATION,
  ENTRANCES,
  GLASS,
  GLOW,
  HOVER_CARD,
  SCALE_FROM,
  TRAVEL,
  type Entrance,
} from './HoverCard.metrics';
import type { Side } from '../../../platform/side-placement';
import { alpha, blend } from '../../../tokens/color';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { MUI_TYPE, muiTypeStyle, type MuiTypeVariantName } from '../../../tokens/mui-type';
import { BLACK, WHITE, drop } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';

/** What MUI lays over a dark paper at elevation 1, which the web's card is. */
const DARK_LIFT = 0.051;

const EASE_IN_OUT = Easing.bezier(0.4, 0, 0.2, 1);
/** CSS's `ease-out`. */
const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);

/** The card's ground, and its arrow's. */
export const groundOf = (theme: UiTheme): string =>
  theme.mode === 'dark' ? blend(theme.palette.background.paper, WHITE, DARK_LIFT) : theme.palette.background.paper;

function shadowOf(theme: UiTheme, variant: HoverCardVariant, glow: boolean): ViewStyle['boxShadow'] {
  if (glow) {
    const color = alpha(theme.palette.primary.main, GLOW.alpha);
    return [{ offsetX: 0, offsetY: 0, blurRadius: GLOW.blur, spreadDistance: GLOW.spread, color }];
  }
  if (variant === 'glass') return drop(GLASS.shadowY, GLASS.shadowBlur, alpha(BLACK, GLASS.shadowAlpha));
  return ELEVATION_SHADOWS[ELEVATION[variant]];
}

export function cardStyle(theme: UiTheme, variant: HoverCardVariant, glow: boolean): ViewStyle {
  return {
    backgroundColor: groundOf(theme),
    borderRadius: theme.spacing(HOVER_CARD.radiusUnits),
    borderWidth: 1,
    borderColor: alpha(theme.palette.divider, BORDER_ALPHA[variant]),
    boxShadow: shadowOf(theme, variant, glow),
  };
}

/** One of MUI's text styles at the theme's density, in the card's ink. */
export function wordsOf(theme: UiTheme, name: MuiTypeVariantName, ink: 'primary' | 'secondary' = 'primary'): TextStyle {
  return {
    ...muiTypeStyle(theme, name, MUI_TYPE[name].fontSize * theme.density.factor),
    color: theme.palette.text[ink],
  };
}

const NO_BORDER = 'transparent';

/** The triangle on the card's edge nearest the trigger, its point `pointsAt` along that edge. */
export function arrowStyle(theme: UiTheme, side: Side, pointsAt: number, length: number): ViewStyle {
  const size = HOVER_CARD.arrow * theme.density.factor;
  const color = groundOf(theme);
  // It stays on the straight part of the edge, clear of the rounded corners.
  const clear = theme.spacing(HOVER_CARD.radiusUnits) + size;
  const along = Math.max(clear, Math.min(length - clear, pointsAt)) - size;
  const base: ViewStyle = { position: 'absolute', width: 0, height: 0, borderWidth: size, borderColor: NO_BORDER };
  switch (side) {
    case 'top':
      return { ...base, bottom: -size, left: along, borderBottomWidth: 0, borderTopColor: color };
    case 'left':
      return { ...base, right: -size, top: along, borderRightWidth: 0, borderLeftColor: color };
    case 'right':
      return { ...base, left: -size, top: along, borderLeftWidth: 0, borderRightColor: color };
    default:
      return { ...base, top: -size, left: along, borderTopWidth: 0, borderBottomColor: color };
  }
}

/** The keyframe's time and curve, for `useEntrance`. */
export const entranceOf = (animation: HoverCardAnimation): { durationMs: number; easing: (value: number) => number } => ({
  durationMs: ENTRANCES[animation].durationMs,
  easing: animation === 'fade' ? EASE_OUT : EASE_IN_OUT,
});

/** What the keyframe changes, read off how far it has run. */
export function movingStyle(theme: UiTheme, animation: HoverCardAnimation, progress: Animated.Value) {
  const { from, scale }: Entrance = ENTRANCES[animation];
  const travel = TRAVEL * theme.density.factor;
  const settling = (start: number) => progress.interpolate({ inputRange: [0, 1], outputRange: [start, 0] });
  return {
    opacity: progress,
    transform: scale
      ? [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [SCALE_FROM, 1] }) }]
      : [{ translateX: settling(from.x * travel) }, { translateY: settling(from.y * travel) }],
  };
}
