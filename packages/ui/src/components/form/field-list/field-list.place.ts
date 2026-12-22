import type { AnchorRect } from '../../../platform/anchor-placement';

/** The least distance the list keeps from the edge it grows towards. */
const EDGE_GAP = 8;

export interface FieldListBoxes {
  field: AnchorRect;
  /** The layer the list is drawn in. */
  layer: AnchorRect;
  /** Everything the list holds, seen or scrolled away. */
  content: AnchorRect;
}

/** Where the list goes in its layer, in the layer's own px. One of `top` and `bottom` is set. */
export interface FieldListPlace {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

/** A browser rounds a view's own size and not its measured box: only a real zoom is one. */
function zoomOf(layer: AnchorRect, layoutWidth: number | null): number {
  if (layoutWidth === null || layoutWidth === 0 || layer.width === 0) return 1;
  const zoom = layer.width / layoutWidth;
  return Math.abs(zoom - 1) < 0.01 ? 1 : zoom;
}

/**
 * THE LIST'S PLACE: UNDER ITS FIELD AND AS WIDE, OVER IT WHERE THERE IS MORE ROOM.
 *
 * Its height gives way instead of its place: it never leaves the field's edge
 * to fit, it scrolls. The keyboard's top ends the layer. The boxes are measured
 * in the window; `layoutWidth`, the layer's width as it was laid out, says how
 * much a page zoomed by CSS stretched them.
 */
export function placeFieldList(
  { field, layer, content }: FieldListBoxes,
  { maxHeight, keyboardTop, layoutWidth }: { maxHeight: number; keyboardTop: number | null; layoutWidth: number | null },
): FieldListPlace {
  const zoom = zoomOf(layer, layoutWidth);
  const layerEnd = layer.y + layer.height;
  const end = keyboardTop === null ? layerEnd : Math.min(layerEnd, keyboardTop);
  const fieldEnd = field.y + field.height;
  const under = (end - fieldEnd) / zoom - EDGE_GAP;
  const over = (field.y - layer.y) / zoom - EDGE_GAP;
  const wanted = Math.min(content.height / zoom, maxHeight);
  const goesOver = wanted > under && over > under;
  return {
    left: (field.x - layer.x) / zoom,
    width: field.width / zoom,
    ...(goesOver ? { bottom: (layerEnd - field.y) / zoom } : { top: (fieldEnd - layer.y) / zoom }),
    maxHeight: Math.max(0, Math.min(maxHeight, goesOver ? over : under)),
  };
}
