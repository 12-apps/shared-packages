import { type SxProps, type Theme } from '@mui/material/styles/index.js';

import type { PopoverPaperLength, PopoverPaperStyle, PopoverVariant } from './Popover.base';
import { POPOVER_EDGE_GAP, POPOVER_MAX_WIDTH, POPOVER_RAISED_RADIUS, POPOVER_RAISED_SHADOW, tallestGap } from './Popover.metrics';
import { rem, rems } from '../../../tokens/relative';
import { inkShadow } from '../../../tokens/shadow';
import { surfaces } from '../../../tokens/surfaces';

/**
 * The paper's cap: 400 design px unless the caller says otherwise. `sx` has
 * always read a number of 1 or less as a fraction of the parent, and that stays so.
 */
const popoverCap = (theme: Theme, maxWidth: number | undefined): string => {
  const cap = maxWidth ?? POPOVER_MAX_WIDTH;
  return cap <= 1 && cap !== 0 ? `${cap * 100}%` : rem(theme, cap);
};

const lengthOf = (theme: Theme, value: PopoverPaperLength): string =>
  typeof value === 'number' ? rem(theme, value) : value;

/** The narrowest of the caps given; one alone is written as it is. */
const narrowest = (...caps: string[]): string => (caps.length === 1 ? caps[0]! : `min(${caps.join(', ')})`);

/** The window less the gap kept at both of its edges, on one side. */
const windowRoom = (theme: Theme, whole: string, edgeGap: number = POPOVER_EDGE_GAP): string =>
  `calc(${whole} - ${rem(theme, 2 * edgeGap)})`;

const CORNERS = [
  'borderRadius',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
] as const;

const corners = (theme: Theme, paperStyle: PopoverPaperStyle): Record<string, string> =>
  Object.fromEntries(
    CORNERS.flatMap((key) => {
      const radius = paperStyle[key];
      return radius === undefined ? [] : [[key, rem(theme, radius)]];
    }),
  );

/** `bare`: the paper paints nothing, whatever MUI's `Paper` and the theme give it. */
const BARE = {
  backgroundColor: 'transparent',
  backgroundImage: 'none',
  backdropFilter: 'none',
  border: 0,
  borderRadius: 0,
  boxShadow: 'none',
  overflow: 'visible',
} as const;

/** `raised`: the host's raised surface, a whole divider edge, a round corner and a long, soft shadow in the theme's ink. */
const raised = (theme: Theme) => ({
  backgroundColor: surfaces(theme).raised,
  border: `1px solid ${theme.palette.divider}`,
  borderRadius: rem(theme, POPOVER_RAISED_RADIUS),
  boxShadow: `${rems(theme, 0, POPOVER_RAISED_SHADOW.y, POPOVER_RAISED_SHADOW.blur)} ${inkShadow(theme, POPOVER_RAISED_SHADOW.alpha)}`,
});

/** What a variant paints over the styled paper; the others are painted there. */
const lookOf = (variant: PopoverVariant): SxProps<Theme>[] => {
  if (variant === 'bare') return [BARE];
  return variant === 'raised' ? [raised] : [];
};

export interface PopoverPaperArgs {
  variant: PopoverVariant;
  /** The `maxWidth` prop, in design px. */
  cap: number | undefined;
  paperStyle: PopoverPaperStyle | undefined;
}

/** What the neutral props say about MUI's paper, for the modal popover. */
export function modalPaperSx({ variant, cap, paperStyle }: PopoverPaperArgs): SxProps<Theme>[] {
  const look = lookOf(variant);
  if (paperStyle === undefined) return [...look, { maxWidth: (theme: Theme) => popoverCap(theme, cap) }];
  const { maxWidth: width, maxHeight: height, overflow, marginTop } = paperStyle;
  return [
    ...look,
    (theme: Theme) => ({
      ...corners(theme, paperStyle),
      maxWidth: narrowest(popoverCap(theme, cap), ...(width === undefined ? [] : [lengthOf(theme, width)])),
      ...(height !== undefined && {
        maxHeight: narrowest(windowRoom(theme, '100%'), lengthOf(theme, height)),
      }),
      ...(overflow !== undefined && { overflow }),
      ...(marginTop !== undefined && { marginTop: rem(theme, marginTop) }),
    }),
  ];
}

/**
 * The content scrolls in the room, not the paper: a paper's own scrollbar is
 * drawn square over its round corners, and outside the content's width.
 */
const SCROLLS_INSIDE = {
  display: 'flex',
  flexDirection: 'column',
  '& > :only-child': { minHeight: 0, overflowY: 'auto' },
} as const;

export interface PlacedPaperArgs extends PopoverPaperArgs {
  /** The least room to the window's edges, in design px. */
  edge: number | undefined;
  /** How tall the paper may be in the room on its side of the anchor, as CSS. */
  room: string | undefined;
}

/** The same for a paper whose place is worked out here: its gap to the anchor is in that place, not a margin. */
export function placedPaperSx({ variant, cap, paperStyle = {}, edge, room }: PlacedPaperArgs): SxProps<Theme>[] {
  const { marginTop: _inThePlace, maxWidth: width, maxHeight: height, ...rest } = paperStyle;
  return [
    ...modalPaperSx({ variant, cap, paperStyle: rest }),
    ...(room === undefined ? [] : [SCROLLS_INSIDE]),
    (theme: Theme) => ({
      // The caps count the paper's edge, whatever the host's reset says.
      boxSizing: 'border-box',
      maxWidth: narrowest(
        windowRoom(theme, '100%', edge),
        popoverCap(theme, cap),
        ...(width === undefined ? [] : [lengthOf(theme, width)]),
      ),
      maxHeight: narrowest(
        windowRoom(theme, '100%', tallestGap(edge)),
        ...(height === undefined ? [] : [lengthOf(theme, height)]),
        ...(room === undefined ? [] : [room]),
      ),
    }),
  ];
}

/** A share of the parent as a share of the window: the non-modal paper's parent is only as wide as the paper. */
const ofWindow = (length: string, unit: 'vw' | 'vh'): string => length.replace(/%$/, unit);

/** The same for the non-modal paper. Its `marginTop` is not here: it moves the popper, not the paper inside it. */
export function noticePaperSx({ variant, cap, paperStyle = {} }: PopoverPaperArgs): SxProps<Theme>[] {
  const { maxWidth: width, maxHeight: height, overflow } = paperStyle;
  return [
    ...lookOf(variant),
    (theme: Theme) => ({
      ...corners(theme, paperStyle),
      maxWidth: narrowest(
        windowRoom(theme, '100vw'),
        ofWindow(popoverCap(theme, cap), 'vw'),
        ...(width === undefined ? [] : [ofWindow(lengthOf(theme, width), 'vw')]),
      ),
      maxHeight: narrowest(
        windowRoom(theme, '100vh'),
        ...(height === undefined ? [] : [ofWindow(lengthOf(theme, height), 'vh')]),
      ),
      ...(overflow !== undefined && { overflow }),
    }),
  ];
}
