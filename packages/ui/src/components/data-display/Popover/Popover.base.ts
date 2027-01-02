import type { ReactNode } from 'react';

import type { AnchorOrigin } from '../../../platform/anchor-placement';
import type { PanelFit } from '../../../platform/anchor-side';

/** A corner, read as MUI reads it: on the anchor for `anchorOrigin`, on the panel for `transformOrigin`. */
export type PopoverCorner = AnchorOrigin;

/** A cap: design px, a share of the window (`'90%'`), or a viewport length (`'80dvh'`). */
export type PopoverPaperLength =
  | number
  | `${number}%`
  | `${number}${'vh' | 'dvh' | 'svh' | 'lvh' | 'vw' | 'dvw' | 'svw' | 'lvw'}`;

/**
 * What a caller may change of the paper on both renderers: the `Drawer`'s
 * `paperStyle`, plus the two a bubble needs (room for a notch outside the paper,
 * a gap to its anchor).
 * Numbers are design px. A cap only ever narrows: the paper never passes the window.
 */
export interface PopoverPaperStyle {
  borderRadius?: number;
  borderTopLeftRadius?: number;
  borderTopRightRadius?: number;
  borderBottomLeftRadius?: number;
  borderBottomRightRadius?: number;
  maxWidth?: PopoverPaperLength;
  maxHeight?: PopoverPaperLength;
  /** `visible` lets a child draw outside the paper; the content then does not scroll. */
  overflow?: 'visible' | 'hidden';
  /** Moves the paper down from its anchor point, or up when negative. */
  marginTop?: number;
}

/**
 * The paper's look. `bare` paints nothing, for a child that draws its own
 * ground, border and corners. `raised` is the theme's raised surface with a
 * whole divider edge and a long, soft shadow in the theme's ink, for a panel
 * that floats over a page of the same paper.
 */
export type PopoverVariant = 'default' | 'glass' | 'arrow' | 'bare' | 'raised';

/**
 * Where the paper stands beside its anchor. A `nonModal` notice reads none of
 * them. With none given the paper stands as `anchorOrigin` and
 * `transformOrigin` say, 16px from the window's edges.
 */
export interface PopoverPlaceProps {
  /** The least distance kept from every edge of the window, in design px. Default 16; less lets the paper nearer and wider, not taller. */
  edgeGap?: number;
  /**
   * Write the corners and the gap for an anchor in the window's upper half: one
   * in the lower half gets their mirror, so the paper opens towards the larger half.
   */
  flip?: boolean;
  /**
   * The content is no taller than the room between the anchor and the window's
   * edge on the paper's side, and scrolls there, so the paper never slides over
   * its anchor. `from` keeps it to that room only when there is at least so much.
   */
  fit?: PanelFit;
  /**
   * The point of the window, from its left, the paper's corner is held to, in
   * place of the anchor's edge: read each time the paper is placed. `null` is
   * the anchor's edge.
   */
  anchorX?: () => number | null;
}

/** What `Popover` means on both renderers. */
export interface PopoverBaseProps extends PopoverPlaceProps {
  open: boolean;
  variant?: PopoverVariant;
  /** The paper's width cap in design px; 1 or less is a share of the window. Default 400. */
  maxWidth?: number;
  paperStyle?: PopoverPaperStyle;
  /** Test id of the root. Default `popover-content`. */
  dataTestId?: string;
  children?: ReactNode;
}
