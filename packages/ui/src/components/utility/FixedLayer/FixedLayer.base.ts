import type { ReactNode } from 'react';

/**
 * THE CONTRACT BOTH `FixedLayer` RENDERERS HONOUR. No MUI and no react-native:
 * this file ships in both declaration outputs.
 */

/** The screen edge the layer holds. */
export type FixedLayerEdge = 'bottom' | 'top';

/**
 * How wide the layer is: the page's column (the content box of the element the
 * layer is written in) or the whole screen.
 */
export type FixedLayerWidth = 'column' | 'screen';

export interface FixedLayerBaseProps {
  /** What floats: a bar, a receipt. The layer draws no surface of its own. */
  children?: ReactNode;
  /** The screen edge it is held to, with that edge's safe-area inset. Defaults to `bottom`. */
  edge?: FixedLayerEdge;
  /** `column` follows the page's column; `screen` spans the screen. Defaults to `column`. */
  width?: FixedLayerWidth;
  /**
   * The layer's height in px, every time it changes, and 0 when it goes: what
   * a scroller adds at the END of what it scrolls so its last row clears the
   * layer. The layer itself takes no room in the page.
   */
  onHeightChange?: (height: number) => void;
  /** Names the layer as a region (`role="region"`), when it holds controls a screen reader should find as a group. */
  label?: string;
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}

/**
 * The CSS variable the web layers on an edge publish on the document root:
 * the TALLEST layer on that edge, in px; unset while none is shown.
 */
export const FIXED_LAYER_ROOM_VAR: Readonly<Record<FixedLayerEdge, string>> = {
  bottom: '--ui-fixed-layer-bottom',
  top: '--ui-fixed-layer-top',
};

/**
 * The room the layers on `edge` cover, as a CSS length: `0px` while none is
 * shown. A scroller pads the END of what it scrolls with it (`pb` for the
 * bottom edge), so its last row scrolls clear of the layer — the only room a
 * layer may cause.
 */
export function fixedLayerRoom(edge: FixedLayerEdge = 'bottom'): string {
  return `var(${FIXED_LAYER_ROOM_VAR[edge]}, 0px)`;
}
