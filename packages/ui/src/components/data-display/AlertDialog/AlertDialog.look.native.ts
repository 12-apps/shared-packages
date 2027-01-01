import type { ViewStyle } from 'react-native';

import type { AlertDialogBaseProps, AlertDialogVariant } from './AlertDialog.base';
import {
  ALERT_DIALOG_CLOSE,
  ALERT_DIALOG_FOOT,
  ALERT_DIALOG_GLOW,
  ALERT_DIALOG_MARGIN,
  ALERT_DIALOG_MAX_WIDTH,
  ALERT_DIALOG_NATIVE,
  ALERT_DIALOG_PAPER,
} from './AlertDialog.metrics';
import { alpha, blend } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { neutralTones } from '../../../tokens/neutral-tones';
import { BLACK, WHITE, type UiShadow } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { DIALOG_PAPER_SHADOW } from '../../feedback/Dialog/Dialog.metrics';
import { heldText, holdContrast } from '../../form/Button/Button.hover';

interface Edges {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** The room around the paper: MUI's margin, or the safe area where that is wider. */
export function layerStyle(theme: UiTheme, insets: Edges): ViewStyle & { paddingLeft: number; paddingRight: number } {
  const gap = theme.spacing(ALERT_DIALOG_NATIVE.edgeGapUnits);
  const edge = (inset: number): number => Math.max(ALERT_DIALOG_MARGIN, inset + gap);
  return {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: edge(insets.top),
    paddingRight: edge(insets.right),
    paddingBottom: edge(insets.bottom),
    paddingLeft: edge(insets.left),
  };
}

/** At the foot the paper meets the window's bottom and sides; above it the room stays. */
export function footLayerStyle(theme: UiTheme, insets: Edges): ViewStyle {
  return {
    flex: 1,
    alignItems: 'stretch',
    justifyContent: 'flex-end',
    paddingTop: layerStyle(theme, insets).paddingTop,
  };
}

/** The paper across the window's foot, clear of the safe area under it. */
export function footPaperStyle(theme: UiTheme, insets: Edges): ViewStyle {
  return {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    paddingBottom: theme.spacing(ALERT_DIALOG_FOOT.bottomUnits) + insets.bottom,
  };
}

/**
 * The column's sides in a paper at the foot: no wider than the measure, and
 * clear of the safe area. On the column, so the measure leaves the X in the
 * paper's corner; the X takes the side inset of its own.
 */
export function footColumnSides(insets: Edges, windowWidth: number, contentMaxWidth?: number): ViewStyle {
  const beyond = contentMaxWidth === undefined ? 0 : Math.max(0, (windowWidth - contentMaxWidth) / 2);
  return { paddingLeft: Math.max(insets.left, beyond), paddingRight: Math.max(insets.right, beyond) };
}

/** With the keyboard up a paper at the foot stands on the keyboard. */
export function footLiftStyle(theme: UiTheme, insets: Edges, overlap: number): ViewStyle | null {
  if (overlap <= 0) return null;
  return { paddingTop: insets.top + theme.spacing(ALERT_DIALOG_NATIVE.edgeGapUnits), paddingBottom: overlap };
}

/**
 * The widest the paper gets in the room the layer leaves it. A browser lets a
 * wide child, such as a field, push a centred box past that room; Yoga does not.
 */
export function paperMaxWidth(theme: UiTheme, insets: Edges, windowWidth: number): number {
  const { paddingLeft, paddingRight } = layerStyle(theme, insets);
  return Math.min(ALERT_DIALOG_MAX_WIDTH, windowWidth - paddingLeft - paddingRight);
}

/** With the keyboard up the paper takes all the height that is left, but for a gap. */
export function liftStyle(theme: UiTheme, insets: Edges, overlap: number): ViewStyle | null {
  if (overlap <= 0) return null;
  const gap = theme.spacing(ALERT_DIALOG_NATIVE.edgeGapUnits);
  return { paddingTop: insets.top + gap, paddingBottom: overlap + gap };
}

const glowShadow = (theme: UiTheme): UiShadow => ({
  offsetX: 0,
  offsetY: 0,
  blurRadius: ALERT_DIALOG_GLOW.blurPx,
  spreadDistance: ALERT_DIALOG_GLOW.spreadPx,
  color: alpha(theme.palette.primary.main, ALERT_DIALOG_GLOW.alpha),
});

export interface AlertDialogLook {
  paper: ViewStyle;
  radius: number;
  title: string;
  description: string;
  /** The variant's own icon. */
  icon: string;
  close: string;
}

/** The paper's fill, and every solid ground its ink may end up on. */
function surfaceOf(theme: UiTheme, variant: AlertDialogVariant): { fill: string; grounds: string[] } {
  const { paper } = theme.palette.background;
  if (variant === 'destructive') {
    const tinted = blend(paper, theme.palette.danger.main, ALERT_DIALOG_PAPER.destructiveTintAlpha);
    return { fill: tinted, grounds: [tinted] };
  }
  if (variant === 'glass') {
    const over = (page: string): string => blend(page, paper, ALERT_DIALOG_NATIVE.glassAlpha);
    return { fill: alpha(paper, ALERT_DIALOG_NATIVE.glassAlpha), grounds: [over(BLACK), over(WHITE)] };
  }
  return { fill: paper, grounds: [paper] };
}

export function alertDialogLook(theme: UiTheme, variant: AlertDialogVariant, glow: boolean, pulse: boolean): AlertDialogLook {
  const { palette } = theme;
  const { fill, grounds } = surfaceOf(theme, variant);
  const destructive = variant === 'destructive';
  const { text, nonText } = resolveContrast(theme.contrast);
  const words = (color: string): string => heldText(color, () => grounds, { white: WHITE, black: BLACK }, text);
  const glyph = (color: string): string =>
    holdContrast(color, grounds, nonText, { white: WHITE, black: BLACK });
  const radius = theme.spacing(ALERT_DIALOG_PAPER.radiusUnits);
  return {
    radius,
    paper: {
      maxHeight: '100%',
      borderRadius: radius,
      borderWidth: ALERT_DIALOG_PAPER.borderWidth,
      borderStyle: 'solid',
      borderColor: alpha(destructive ? palette.danger.main : palette.divider, ALERT_DIALOG_PAPER.borderAlpha),
      backgroundColor: fill,
      boxShadow: glow ? [glowShadow(theme)] : [...DIALOG_PAPER_SHADOW],
      // The glow and the ring are drawn outside the paper's edge.
      overflow: glow || pulse ? 'visible' : 'hidden',
      // It takes the focus only when no button can; the browser's ring round all of it says nothing.
      outlineWidth: 0,
    },
    title: words(palette.text.primary),
    description: words(palette.text.secondary),
    icon: glyph(destructive ? palette.danger.main : palette.primary.main),
    close: glyph(neutralTones(theme).muted),
  };
}

/** Where the layer and the paper stand, centred or at the foot. */
export function placementLook(
  theme: UiTheme,
  insets: Edges,
  windowWidth: number,
  { placement, contentMaxWidth }: Pick<AlertDialogBaseProps, 'placement' | 'contentMaxWidth'>,
): { layer: ViewStyle; lift: (overlap: number) => ViewStyle | null; paper: ViewStyle; sides: ViewStyle | null; close: ViewStyle | null } {
  if (placement !== 'foot') {
    return {
      layer: layerStyle(theme, insets),
      lift: (overlap) => liftStyle(theme, insets, overlap),
      paper: { maxWidth: paperMaxWidth(theme, insets, windowWidth) },
      sides: null,
      close: null,
    };
  }
  return {
    layer: footLayerStyle(theme, insets),
    lift: (overlap) => footLiftStyle(theme, insets, overlap),
    paper: footPaperStyle(theme, insets),
    sides: footColumnSides(insets, windowWidth, contentMaxWidth),
    // The paper reaches the window's side, so the X clears the safe area itself.
    close: { right: theme.spacing(ALERT_DIALOG_CLOSE.insetUnits) + insets.right },
  };
}
