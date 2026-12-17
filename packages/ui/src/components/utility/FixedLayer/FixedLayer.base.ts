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

/** The ground the layer paints edge to edge, safe-area strip included: `Box`'s `bg` surfaces. */
export type FixedLayerSurface = 'default' | 'paper' | 'raised' | 'sunken';

export interface FixedLayerBaseProps {
  /** What floats: a bar, a receipt. Laid out as a column on the layer's `surface`. */
  children?: ReactNode;
  /**
   * The screen edge it is held to. Defaults to `bottom`. The bottom layer
   * stands on the page's docked bottom bar (web: AppFrame's
   * `--app-bottom-inset`); the top layer is held to the screen's top, over the
   * page's header.
   */
  edge?: FixedLayerEdge;
  /**
   * The ground the layer paints, edge to edge: its children AND the strip the
   * edge's safe-area inset pads (a notched phone's home indicator or status
   * bar), so the page never shows through that strip. Give a bar the surface
   * its own children would have painted. None: the layer is see-through, for
   * content that floats on the page (a lone button).
   */
  surface?: FixedLayerSurface;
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
