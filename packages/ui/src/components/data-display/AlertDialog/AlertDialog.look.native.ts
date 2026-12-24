import type { ViewStyle } from 'react-native';

import type { AlertDialogVariant } from './AlertDialog.base';
import {
  ALERT_DIALOG_GLOW,
  ALERT_DIALOG_MARGIN,
  ALERT_DIALOG_MAX_WIDTH,
  ALERT_DIALOG_NATIVE,
  ALERT_DIALOG_PAPER,
} from './AlertDialog.metrics';
import { alpha, blend, decomposeColor, getContrastRatio } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { holdContrast } from '../../../tokens/hold-contrast';
import { neutralTones } from '../../../tokens/neutral-tones';
import { BLACK, WHITE, type UiShadow } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { DIALOG_PAPER_SHADOW } from '../../feedback/Dialog/Dialog.metrics';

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
    const tinted = blend(paper, tintOf(theme.palette.danger), ALERT_DIALOG_PAPER.destructiveTintAlpha);
    return { fill: tinted, grounds: [tinted] };
  }
  if (variant === 'glass') {
    const over = (page: string): string => blend(page, paper, ALERT_DIALOG_NATIVE.glassAlpha);
    return { fill: alpha(paper, ALERT_DIALOG_NATIVE.glassAlpha), grounds: [over(BLACK), over(WHITE)] };
  }
  return { fill: paper, grounds: [paper] };
}

/** The color where it reads as it is painted, its own alpha counted; or else the nearest solid one that does. */
function wordsInk(color: string, grounds: string[], min: number): string {
  const opacity = decomposeColor(color).values[3] ?? 1;
  const painted = grounds.map((ground) => blend(ground, color, opacity));
  if (painted.every((ink, index) => getContrastRatio(ink, grounds[index] as string) >= min)) return color;
  return holdContrast(painted[0] as string, grounds, min, { white: WHITE, black: BLACK });
}

export function alertDialogLook(theme: UiTheme, variant: AlertDialogVariant, glow: boolean, pulse: boolean): AlertDialogLook {
  const { palette, contrast } = theme;
  const { fill, grounds } = surfaceOf(theme, variant);
  const destructive = variant === 'destructive';
  const glyph = (color: string): string =>
    holdContrast(color, grounds, contrast.nonText, { white: WHITE, black: BLACK });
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
    title: wordsInk(palette.text.primary, grounds, contrast.text),
    description: wordsInk(palette.text.secondary, grounds, contrast.text),
    icon: glyph(destructive ? palette.danger.main : palette.primary.main),
    close: glyph(neutralTones(theme).muted),
  };
}
