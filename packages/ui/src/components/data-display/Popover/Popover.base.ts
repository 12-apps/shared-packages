import type { ReactNode } from 'react';

import type { AnchorOrigin } from '../../../platform/anchor-placement';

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

/** What `Popover` means on both renderers. */
export interface PopoverBaseProps {
  open: boolean;
  variant?: PopoverVariant;
  /** The paper's width cap in design px; 1 or less is a share of the window. Default 400. */
  maxWidth?: number;
  paperStyle?: PopoverPaperStyle;
  /** Test id of the root. Default `popover-content`. */
  dataTestId?: string;
  children?: ReactNode;
}
