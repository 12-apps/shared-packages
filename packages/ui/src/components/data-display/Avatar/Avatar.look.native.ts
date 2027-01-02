import { processColor, type TextStyle, type ViewStyle } from 'react-native';

import type { AvatarSize, AvatarVariant } from './Avatar.base';
import { fillInk } from './Avatar.ink';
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
  avatarErrorPaint,
  avatarRole,
  spinnerMark,
} from './Avatar.metrics';
import { glassOf, paneOf } from '../../../tokens/glass';
import { roleHalo, roleWash } from '../../../tokens/role-paint';
import type { UiTheme } from '../../../tokens/theme';
import type { ColorValue } from '../../../tokens/vocabulary';

const errorPaint = (theme: UiTheme) => avatarErrorPaint(theme, theme.palette.danger.main, theme.palette.danger.contrastText);

/** `square` is sharp, `rounded` takes a spacing unit, `circle` and `status` are round. */
export function avatarRadius(theme: UiTheme, variant: AvatarVariant, box: number): number {
  if (variant === 'square') return 0;
  if (variant === 'rounded') return theme.spacing(ROUNDED_RADIUS_UNITS);
  return box / 2;
}

/** The host's `fill`, or the accent where there is none and where a device cannot read it. */
export const groundOf = (main: string, fill: string | undefined): string => (fill && processColor(fill) != null ? fill : main);

/** The ink of the initials and of the glyph: the accent's, the one that reads on the host's `fill`, or the failed portrait's. */
export const avatarInk = (theme: UiTheme, color: ColorValue, fill?: string, imageError = false): string =>
  imageError ? errorPaint(theme).ink : fillInk(theme, avatarAccent(theme, color).contrastText, fill);

export interface AvatarSurfaceArgs {
  variant: AvatarVariant;
  size: AvatarSize;
  color: ColorValue;
  fill?: string;
  glow: boolean;
  bordered: boolean;
  interactive: boolean;
  hasError: boolean;
}

/** The avatar box: MUI's square, its radius, the accent behind the initials. */
export function avatarSurfaceStyle(theme: UiTheme, a: AvatarSurfaceArgs): ViewStyle {
  const { box } = AVATAR_SIZES[a.size];
  const accent = avatarAccent(theme, a.color);
  return {
    width: box,
    height: box,
    borderRadius: avatarRadius(theme, a.variant, box),
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: a.hasError ? errorPaint(theme).fill : groundOf(accent.main, a.fill),
    cursor: a.interactive ? 'pointer' : 'auto',
    ...(a.bordered
      ? {
          borderWidth: BORDER_WIDTH,
          borderColor: theme.palette.background.paper,
          boxShadow: `0 0 0 1px ${glassOf(paneOf(theme.palette.divider, BORDER_HALO_ALPHA))}`,
        }
      : {}),
    ...(a.glow
      ? { boxShadow: `0 0 ${GLOW.blur}px ${GLOW.spread}px ${roleHalo(avatarRole(theme, a.color), GLOW.alpha)}` }
      : {}),
  };
}

/** The initials, in the ink that reads behind them, at the size's own step. */
export function avatarTextStyle(
  theme: UiTheme,
  size: AvatarSize,
  { color, fill, imageError }: { color: ColorValue; fill?: string; imageError: boolean },
): TextStyle {
  return {
    fontFamily: theme.typography.fontFamily,
    fontSize: AVATAR_SIZES[size].fontSize,
    textAlign: 'center',
    color: avatarInk(theme, color, fill, imageError),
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
    backgroundColor: glassOf(paneOf(theme.palette.background.paper, LOADING_OVERLAY.paperAlpha)),
  };
}

/** `disc` is what the avatar paints under the overlay. */
export function avatarSpinnerStyle(theme: UiTheme, size: AvatarSize, disc: string): ViewStyle {
  const ring = AVATAR_SIZES[size].box * SPINNER.scale;
  return {
    width: ring,
    height: ring,
    borderRadius: ring / 2,
    borderWidth: SPINNER.ringWidth,
    borderColor: roleWash(theme.palette.primary, SPINNER.trackAlpha),
    borderTopColor: spinnerMark(theme, theme.palette.primary, disc),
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
