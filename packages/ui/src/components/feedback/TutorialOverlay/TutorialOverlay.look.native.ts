import type { TextStyle, ViewStyle } from 'react-native';

import { TUTORIAL_METRICS as M } from './TutorialOverlay.metrics';
import type { TutorialBox } from './TutorialOverlay.placement';
import { alpha } from '../../../tokens/color';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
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

/**
 * The card's paper: the theme's paper at 98%, a faint divider edge, elevation 12.
 * It is never wider than the layer less its clearance on each side, and never
 * taller than `maxHeight`, the room on the side it took (`placeTutorialCard`):
 * on a short screen its body scrolls, its buttons stay in reach and its target
 * stays in sight. No cap until the card is placed, so its first layout gives
 * its whole height.
 */
export function cardStyle(theme: UiTheme, layer: { width: number }, maxHeight?: number): ViewStyle {
  return {
    position: 'absolute',
    maxWidth: Math.min(M.cardMaxWidth, layer.width - M.edge * 2),
    maxHeight,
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

/** How far the arrow's centre keeps from the card's corners: the corner's rounding and one arrow more. */
export const arrowInset = (theme: UiTheme): number => theme.radius.md + M.arrow;

/** The arrow on each side, its centre `at` px along that edge (`placeTutorialCard`'s `arrow`). */
const ARROW_SIDES: Record<string, (at: number) => ViewStyle> = {
  top: (at) => ({ bottom: -M.arrowOut, left: at - M.arrow / 2, borderTopWidth: 0, borderLeftWidth: 0 }),
  bottom: (at) => ({ top: -M.arrowOut, left: at - M.arrow / 2, borderBottomWidth: 0, borderRightWidth: 0 }),
  left: (at) => ({ right: -M.arrowOut, top: at - M.arrow / 2, borderLeftWidth: 0, borderBottomWidth: 0 }),
  right: (at) => ({ left: -M.arrowOut, top: at - M.arrow / 2, borderRightWidth: 0, borderTopWidth: 0 }),
};

/**
 * The square turned 45° that points the card at its target, painted as the card
 * is, with its centre `at` px along the card's edge. `null` on no side.
 */
export function arrowStyle(theme: UiTheme, placement: string, at: number | null): ViewStyle | null {
  const side = ARROW_SIDES[placement];
  if (side === undefined || at === null) return null;
  return {
    position: 'absolute',
    width: M.arrow,
    height: M.arrow,
    backgroundColor: alpha(theme.palette.background.paper, 0.98),
    borderWidth: 1,
    borderColor: alpha(theme.palette.divider, 0.18),
    transform: [{ rotate: '45deg' }],
    ...side(at),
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

/** The least of the card's body kept in sight on a short screen: one line of its text (`placeTutorialCard`'s `leastHeight`). */
export const bodyLeast = (theme: UiTheme): number => muiTypeStyle(theme, 'body2').lineHeight;

/** How far the close button sits out of the title's row, up and to the end, toward the card's corner. */
export const closeOut = (theme: UiTheme): number => theme.spacing(1);

/**
 * The scrolling body's clip pushed out by `bodyBleed` and its content pulled
 * back in, so it sits where it would unclipped: room for a focus ring and the
 * scaled dot, and, at the top and the end, for the close button that sits
 * `closeOut` past the title's row, its ring and its pressed circle.
 */
export function bodyBleedStyle(theme: UiTheme): { box: ViewStyle; content: ViewStyle } {
  const atClose = M.bodyBleed + closeOut(theme);
  return {
    box: { marginTop: -atClose, marginRight: -atClose, marginBottom: -M.bodyBleed, marginLeft: -M.bodyBleed },
    content: { paddingTop: atClose, paddingRight: atClose, paddingBottom: M.bodyBleed, paddingLeft: M.bodyBleed },
  };
}

/** How much taller the body's own frame is than the room it takes in the card: its bleed above and below. */
export const bodyBleedHeight = (theme: UiTheme): number => 2 * M.bodyBleed + closeOut(theme);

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
