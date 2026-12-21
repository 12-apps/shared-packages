import type { ReactNode } from 'react';

export type DrawerVariant = 'left' | 'right' | 'top' | 'bottom' | 'glass';
export type DrawerAnchor = 'left' | 'right' | 'top' | 'bottom';

/**
 * A length both renderers can draw: a number is design px, a string is a share
 * of the drawer's room or of the window, in the units each side resolves.
 */
export type DrawerPaperLength =
  | number
  | `${number}%`
  | `${number}${'vh' | 'dvh' | 'svh' | 'lvh' | 'vw' | 'dvw' | 'svw' | 'lvw'}`;

/**
 * THE SLIDING SURFACE'S SHAPE, ASKED FOR ONCE.
 *
 * What a caller changes about the paper on both renderers: rounded corners on
 * a bottom sheet, and how far the paper may grow. A `maxWidth` on a `top` or
 * `bottom` drawer centres the paper in the window. Omit it and the drawer
 * draws exactly as it does without it.
 */
export interface DrawerPaperStyle {
  borderRadius?: number;
  borderTopLeftRadius?: number;
  borderTopRightRadius?: number;
  borderBottomLeftRadius?: number;
  borderBottomRightRadius?: number;
  maxWidth?: DrawerPaperLength;
  maxHeight?: DrawerPaperLength;
}

/** What a drawer is on both renderers; each one's `width`/`height` strings are its own. */
export interface DrawerBaseProps {
  children: ReactNode;
  open: boolean;
  onClose: () => void;
  variant?: DrawerVariant;
  /** The edge the drawer slides from; wins over the one `variant` names. */
  anchor?: DrawerAnchor;
  backdrop?: boolean;
  hideBackdrop?: boolean;
  /** The paper's corners and limits, on both renderers. */
  paperStyle?: DrawerPaperStyle;
  dataTestId?: string;
}

export interface DrawerHeaderBaseProps {
  children: ReactNode;
  onClose?: () => void;
  showCloseButton?: boolean;
  /**
   * Accessible name for the close button. Defaults to "Close drawer".
   *
   * A drawer that is not a drawer to its user needs to say what it closes:
   * the report builder's block panel is a docked side panel, and "Fechar
   * painel" is what its spec asks to hear (FUT-755). Left unset the wording is
   * unchanged, so existing consumers asserting on the default keep passing.
   */
  closeLabel?: string;
  dataTestId?: string;
}

export interface DrawerContentBaseProps {
  children: ReactNode;
  padding?: boolean;
  dataTestId?: string;
}

/** `variant` doubles as a position preset, but an explicit `anchor` always wins. */
export function resolveDrawerAnchor(
  anchor: DrawerAnchor | undefined,
  variant: DrawerVariant | undefined,
): DrawerAnchor {
  if (anchor) return anchor;
  if (variant === 'glass') return 'right';
  return variant ?? 'left';
}
