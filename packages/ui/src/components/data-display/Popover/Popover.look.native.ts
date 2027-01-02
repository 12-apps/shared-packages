import type { ViewStyle } from 'react-native';

import type { PopoverPaperLength, PopoverPaperStyle, PopoverVariant } from './Popover.base';
import {
  POPOVER_BORDER,
  POPOVER_EDGE_GAP,
  POPOVER_ELEVATION,
  POPOVER_MAX_WIDTH,
  POPOVER_RAISED_RADIUS,
  POPOVER_RAISED_SHADOW,
} from './Popover.metrics';
import type { BoxSize } from '../../../platform/anchor-placement';
import { widthCap } from '../../../platform/width-cap';
import { alpha } from '../../../tokens/color';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { inkShadow } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';

/** The paper's ground, edge and shadow. `default`, `glass` and `arrow` paint alike, as they do on the web. */
function surface(theme: UiTheme, variant: PopoverVariant): ViewStyle {
  if (variant === 'bare') return {};
  const { background, divider } = theme.palette;
  if (variant === 'raised') {
    const { y, blur, alpha: share } = POPOVER_RAISED_SHADOW;
    return {
      backgroundColor: background.paper,
      borderWidth: POPOVER_BORDER.width,
      borderColor: divider,
      borderRadius: POPOVER_RAISED_RADIUS,
      boxShadow: `0 ${y}px ${blur}px ${inkShadow(theme, share)}`,
    };
  }
  return {
    backgroundColor: background.paper,
    borderWidth: POPOVER_BORDER.width,
    borderColor: alpha(divider, POPOVER_BORDER.alpha),
    borderRadius: theme.radius.md,
    boxShadow: ELEVATION_SHADOWS[POPOVER_ELEVATION],
  };
}

/** A length in px: `%` is a share of `whole`, `vw` and `vh` (and their kin) of the window's side they name. */
function lengthOf(value: PopoverPaperLength, whole: number, window: BoxSize): number {
  if (typeof value === 'number') return value;
  const share = Number.parseFloat(value) / 100;
  if (value.endsWith('vw')) return share * window.width;
  if (value.endsWith('vh')) return share * window.height;
  return share * whole;
}

/** Every cap that was asked for, and the window's own: the narrowest wins. */
function caps({ paperStyle: paper, maxWidth, window, edgeGap = POPOVER_EDGE_GAP, room: tallest }: PopoverLookArgs): ViewStyle {
  const room = { width: window.width - 2 * edgeGap, height: tallest };
  const width = paper.maxWidth === undefined ? room.width : lengthOf(paper.maxWidth, window.width, window);
  const height = paper.maxHeight === undefined ? room.height : lengthOf(paper.maxHeight, window.height, window);
  return {
    maxWidth: Math.min(room.width, widthCap(maxWidth ?? POPOVER_MAX_WIDTH, window.width), width),
    maxHeight: Math.min(room.height, height),
  };
}

export interface PopoverLookArgs {
  theme: UiTheme;
  window: BoxSize;
  variant: PopoverVariant;
  maxWidth: number | undefined;
  paperStyle: PopoverPaperStyle;
  /** The least distance to the window's edges. */
  edgeGap?: number | undefined;
  /** How tall the paper may be where it stands: the `maxHeight` of `useAnchoredPanel`. */
  room: number;
}

/** Whether a child may draw outside the paper. */
export function spillsOver(variant: PopoverVariant, paperStyle: PopoverPaperStyle): boolean {
  return (paperStyle.overflow ?? (variant === 'bare' ? 'visible' : 'hidden')) === 'visible';
}

/** What the paper's border adds to its content, top and bottom together. */
export const borderOf = (variant: PopoverVariant): number => (variant === 'bare' ? 0 : 2 * POPOVER_BORDER.width);

/** All the paper paints. Each key of `paperStyle` is read by name, so no other style reaches the view. */
export function popoverPaper(args: PopoverLookArgs): ViewStyle[] {
  const { theme, variant, paperStyle } = args;
  const corners: ViewStyle = {};
  for (const key of CORNERS) {
    const radius = paperStyle[key];
    if (radius !== undefined) corners[key] = radius;
  }
  return [
    surface(theme, variant),
    corners,
    caps(args),
    { overflow: spillsOver(variant, paperStyle) ? 'visible' : 'hidden' },
  ];
}

const CORNERS = [
  'borderRadius',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
] as const;
