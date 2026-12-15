import type { ReactNode, RefObject } from 'react';

/**
 * THE CONTRACT BOTH `TopLayer` RENDERERS HONOUR. No MUI and no react-native:
 * this file ships in both declaration outputs.
 */

/** Anything that can take the focus: a DOM element on the web, a native host component. */
export interface Focusable {
  focus: () => void;
}

export interface TopLayerBaseProps {
  /** Mounted while `true`; nothing is drawn while `false`. */
  open: boolean;
  /** The way out: Escape on the web (consumed, so nothing under the layer hears it), Back on Android. */
  onClose: () => void;
  /** The layer's accessible name: it is a modal dialog over everything else. */
  label: string;
  /** Fills the whole screen, as a column. */
  children?: ReactNode;
  /**
   * The control that takes the focus when the layer opens — its way out, as a
   * rule. Without one, the layer itself takes it.
   */
  initialFocusRef?: RefObject<Focusable | null>;
  /** `false` leaves Escape (and Android's Back) to the layer's own controls. Defaults to `true`. */
  closeOnEscape?: boolean;
  dataTestId?: string;
}

export interface EscapeKeyOptions {
  /** Listens only while `true`. */
  active: boolean;
  /**
   * Web only: a key that landed inside a dialog (`role="dialog"` or
   * `"alertdialog"`) is that dialog's own, and is left to it. For a pane that
   * sits IN a screen rather than over it, where the host may open a dialog on top.
   */
  ignoreInsideDialog?: boolean;
}
