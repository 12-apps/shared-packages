import type { ReactNode } from 'react';

import type { BoxPx } from '../../layout/Box/box-px';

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

/**
 * How high the layer is drawn, by name: `appBar` is above the page's content
 * and under every Drawer, Dialog and toast; `modal` is level with a Dialog, for
 * a notice that must stay above the app's own bars; `snackbar` is level with a
 * toast, above every Dialog. Two layers of one name stack in the order they
 * were mounted.
 */
export type FixedLayerLevel = 'appBar' | 'modal' | 'snackbar';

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
   * Room kept OUTSIDE the layer's box, at the held edge and at both sides, in
   * spacing units (`Box`'s `m`): a card that floats off the screen's edge. The
   * page shows through it and takes the taps in it. The safe-area insets are
   * then kept outside the box too, so `surface` paints the card and no strip.
   * The height the layer reports includes the held edge's room. None (and `0`):
   * the box touches the edge.
   */
  margin?: number;
  /**
   * How far off the held edge the layer stands, in spacing units: a notice
   * under the page's header. It takes the place of `margin`, of the safe-area
   * inset and of a docked bar at that edge; `margin` still keeps the sides. A
   * device adds the edge's safe-area inset to it.
   */
  offset?: number;
  /**
   * Web: the name of a CSS variable that a page may set to a length of its own
   * in place of `offset` (`--checkout-notice-top`). Unset, `offset` stands. A
   * device has no CSS variables, so there it changes nothing. Read only with
   * an `offset`.
   */
  offsetVar?: `--${string}`;
  /**
   * The widest the layer's box grows, centred in its `width`: the page shows at
   * its sides and takes the taps there. A number is design px and follows the
   * type scale, `'px(440)'` is that very px at any scale, both as `Box`'s
   * `maxWidth` reads them; a device draws either as that number. None: it fills its `width`.
   */
  maxWidth?: number | BoxPx;
  /** The radius of the box's corners, for a `surface` that floats off the edge: a length as `maxWidth`'s. None: square. */
  radius?: number | BoxPx;
  /** How high it is drawn: the theme's `zIndex` of that name. Defaults to `appBar`. */
  layer?: FixedLayerLevel;
  /**
   * Web: draw the layer where it is written, from the first render, instead of
   * in `document.body`. It is still `position: fixed`, but an ancestor with a
   * `transform`, a `filter` or a container query then holds it instead of the
   * screen, and an ancestor's own stacking order caps its `layer`. A device has
   * no portal, so there it moves nothing. Defaults to `false`.
   */
  disablePortal?: boolean;
  /**
   * The layer's height in px, its `margin` at the held edge included, every time it changes, and 0 when it goes: what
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
