import type { ReactNode } from 'react';

/** What a sheet is on both renderers; each one's `position`, `size` and `style` are its own. */
export interface SheetBaseProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
  title?: string;
  description?: string;
  showCloseButton?: boolean;
  /**
   * The close button's accessible name. Defaults to `close`, as the Dialog's
   * does; a pt-BR host passes `UI_LABELS['pt-BR'].common.close`.
   */
  closeLabel?: string;
  /** The grab bar over a bottom sheet's header. */
  showHandle?: boolean;
  /** Pinned under what scrolls. */
  footer?: ReactNode;
  /** A bottom sheet as wide as the window, past its own ceiling. A side sheet is always as tall as it. */
  fullHeight?: boolean;
  /**
   * The drawer's stacking level, its veil one below. For a sheet opened over a
   * `StackedModal` stack (1300 and up), which the drawer's default (1200) would
   * slide under.
   */
  zIndex?: number;
  /**
   * Announce the panel as a modal dialog named by its `title`: `role="dialog"`,
   * `aria-modal` and `aria-labelledby`. Off by default — a sheet used as a side
   * panel or a menu is not a dialog.
   */
  asDialog?: boolean;
  dataTestId?: string;
}
