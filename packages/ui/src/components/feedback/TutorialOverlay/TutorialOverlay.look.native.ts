import type { TextStyle, ViewStyle } from 'react-native';

import { TUTORIAL_METRICS as M } from './TutorialOverlay.metrics';
import type { TutorialBox } from './TutorialOverlay.placement';
import { alpha } from '../../../tokens/color';
import { ABSOLUTE_INK, ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';

/** The dimming over the page (the web's `scrim(theme, 0.7)`: black at 70%). */
export const scrimStyle: ViewStyle = { position: 'absolute', backgroundColor: alpha(ABSOLUTE_INK.black, M.scrim) };

/** The ring's box: the target and its clearance on each side. */
export function ringBox(target: TutorialBox, clearance: number): TutorialBox {
  return {
    top: target.top - clearance,
    left: target.left - clearance,
    width: target.width + clearance * 2,
    height: target.height + clearance * 2,
  };
}

/** The ring itself: a border of the white at half, at the ring's box. */
export const ringStyle = (box: TutorialBox): ViewStyle => ({
  position: 'absolute',
  ...box,
  borderRadius: M.ringRadius,
  borderWidth: M.ringBorder,
  borderColor: alpha(ABSOLUTE_INK.white, M.ringSheen),
});

/**
 * The four bands round the ring the spotlight darkens once more, as the web's
 * `::before` with its 9999px shadow does: above, below, and either side.
 */
export function aroundTheRing(ring: TutorialBox, layer: { width: number; height: number }): ViewStyle[] {
  const below = ring.top + ring.height;
  const right = ring.left + ring.width;
  return [
    { top: 0, left: 0, width: layer.width, height: Math.max(0, ring.top) },
    { top: below, left: 0, width: layer.width, height: Math.max(0, layer.height - below) },
    { top: ring.top, left: 0, width: Math.max(0, ring.left), height: ring.height },
    { top: ring.top, left: right, width: Math.max(0, layer.width - right), height: ring.height },
  ];
}

/** The card's paper: the theme's paper at 98%, a faint divider edge, elevation 12. */
export function cardStyle(theme: UiTheme, layerWidth: number): ViewStyle {
  return {
    position: 'absolute',
    maxWidth: Math.min(M.cardMaxWidth, layerWidth - M.edge * 2),
    padding: theme.spacing(3),
    gap: theme.spacing(2),
    backgroundColor: alpha(theme.palette.background.paper, 0.98),
    borderWidth: 1,
    borderColor: alpha(theme.palette.divider, 0.18),
    borderRadius: theme.radius.md,
    boxShadow: ELEVATION_SHADOWS[12],
    zIndex: M.zAbove.card,
  };
}

const ARROW_SIDES: Record<string, ViewStyle> = {
  top: { bottom: -M.arrowOut, left: '50%', marginLeft: -M.arrow / 2, borderTopWidth: 0, borderLeftWidth: 0 },
  bottom: { top: -M.arrowOut, left: '50%', marginLeft: -M.arrow / 2, borderBottomWidth: 0, borderRightWidth: 0 },
  left: { right: -M.arrowOut, top: '50%', marginTop: -M.arrow / 2, borderLeftWidth: 0, borderBottomWidth: 0 },
  right: { left: -M.arrowOut, top: '50%', marginTop: -M.arrow / 2, borderRightWidth: 0, borderTopWidth: 0 },
};

/** The square turned 45° that points the card at its target, painted as the card is. `null` on no side. */
export function arrowStyle(theme: UiTheme, placement: string): ViewStyle | null {
  const side = ARROW_SIDES[placement];
  if (side === undefined) return null;
  return {
    position: 'absolute',
    width: M.arrow,
    height: M.arrow,
    backgroundColor: alpha(theme.palette.background.paper, 0.98),
    borderWidth: 1,
    borderColor: alpha(theme.palette.divider, 0.18),
    transform: [{ rotate: '45deg' }],
    ...side,
  };
}

export const titleStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'h6'),
  fontWeight: '700',
  flex: 1,
  color: theme.palette.text.primary,
});

export const contentStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body2'),
  color: theme.palette.text.secondary,
});

export const progressTextStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'caption'),
  color: theme.palette.text.secondary,
  textAlign: 'center',
});

/** A step dot: done in the success colour, the current one in the primary and half as big again, the rest faint. */
export function dotStyle(theme: UiTheme, index: number, current: number): ViewStyle {
  const { success, primary, text } = theme.palette;
  return {
    width: M.dot,
    height: M.dot,
    borderRadius: M.dot / 2,
    backgroundColor: index < current ? success.main : index === current ? primary.main : alpha(text.primary, 0.3),
    transform: [{ scale: index === current ? M.activeDotScale : 1 }],
  };
}

/** The glyphs' sizes: a small MUI button's start or end icon, and a small `IconButton`'s (`fontSize="small"`). */
export const GLYPH = { button: 18, restart: 20 } as const;
