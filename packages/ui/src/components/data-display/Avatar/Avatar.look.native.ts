import type { TextStyle, ViewStyle } from 'react-native';

import type { AvatarSize, AvatarVariant } from './Avatar.base';
import {
  AVATAR_SIZES,
  BORDER_HALO_ALPHA,
  BORDER_WIDTH,
  GLOW,
  LOADING_OVERLAY,
  ROUNDED_RADIUS_UNITS,
  SPINNER,
  STATUS_DOT,
  avatarAccent,
  avatarPaint,
} from './Avatar.metrics';
import { glassOf } from '../../../tokens/glass';
import { roleHalo, roleMark, roleWash } from '../../../tokens/role-paint';
import type { UiTheme } from '../../../tokens/theme';
import type { ColorValue } from '../../../tokens/vocabulary';

/** `square` is sharp, `rounded` takes a spacing unit, `circle` and `status` are round. */
export function avatarRadius(theme: UiTheme, variant: AvatarVariant, box: number): number {
  if (variant === 'square') return 0;
  if (variant === 'rounded') return theme.spacing(ROUNDED_RADIUS_UNITS);
  return box / 2;
}

export interface AvatarSurfaceArgs {
  variant: AvatarVariant;
  size: AvatarSize;
  color: ColorValue;
  glow: boolean;
  bordered: boolean;
  interactive: boolean;
  hasError: boolean;
}

/** The avatar box: MUI's square, its radius, the accent behind the initials. */
export function avatarSurfaceStyle(theme: UiTheme, a: AvatarSurfaceArgs): ViewStyle {
  const { box } = AVATAR_SIZES[a.size];
  return {
    width: box,
    height: box,
    borderRadius: avatarRadius(theme, a.variant, box),
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: avatarPaint(theme, a.color, a.hasError).fill,
    cursor: a.interactive ? 'pointer' : 'auto',
    ...(a.bordered
      ? {
          borderWidth: BORDER_WIDTH,
          borderColor: theme.palette.background.paper,
          boxShadow: `0 0 0 1px ${glassOf({ color: theme.palette.divider, share: BORDER_HALO_ALPHA })}`,
        }
      : {}),
    ...(a.glow
      ? { boxShadow: `0 0 ${GLOW.blur}px ${GLOW.spread}px ${roleHalo(avatarAccent(theme, a.color), GLOW.alpha)}` }
      : {}),
  };
}

/** The initials, in the accent's contrast ink at the size's own step. */
export function avatarTextStyle(
  theme: UiTheme,
  size: AvatarSize,
  color: ColorValue,
  hasError: boolean,
): TextStyle {
  return {
    fontFamily: theme.typography.fontFamily,
    fontSize: AVATAR_SIZES[size].fontSize,
    textAlign: 'center',
    color: avatarPaint(theme, color, hasError).ink,
  };
}

/** The wash over a loading avatar, and the ring spinning in it. */
export function avatarLoadingStyle(theme: UiTheme, size: AvatarSize, radius: number): ViewStyle {
  const { box } = AVATAR_SIZES[size];
  return {
    position: 'absolute',
    top: 0,
    left: 0,
    width: box,
    height: box,
    borderRadius: radius,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glassOf({ color: theme.palette.background.paper, share: LOADING_OVERLAY.paperAlpha }),
  };
}

export function avatarSpinnerStyle(theme: UiTheme, size: AvatarSize): ViewStyle {
  const ring = AVATAR_SIZES[size].box * SPINNER.scale;
  return {
    width: ring,
    height: ring,
    borderRadius: ring / 2,
    borderWidth: SPINNER.ringWidth,
    borderColor: roleWash(theme.palette.primary, SPINNER.trackAlpha),
    borderTopColor: roleMark(theme, theme.palette.primary),
  };
}

/** MUI's `Badge` dot, anchored bottom-right of a circular avatar. */
export function avatarStatusDotStyle(theme: UiTheme, size: AvatarSize, color: string): ViewStyle {
  const { box } = AVATAR_SIZES[size];
  const dot = Math.max(STATUS_DOT.min, box * STATUS_DOT.scale);
  // MUI's `overlap="circular"` puts the dot's centre 14% in from the corner.
  const inset = box * STATUS_DOT.anchor - dot / 2;
  return {
    position: 'absolute',
    right: inset,
    bottom: inset,
    width: dot,
    height: dot,
    borderRadius: dot / 2,
    backgroundColor: color,
    borderWidth: STATUS_DOT.borderWidth,
    borderColor: theme.palette.background.paper,
  };
}
