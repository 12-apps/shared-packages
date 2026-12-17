import { FIXED_LAYER_ROOM_VAR, type FixedLayerEdge } from './FixedLayer.base';

/**
 * THE ROOM THE WEB LAYERS PUBLISH (ADR 0121: an overlay takes no room in the
 * page; it publishes its height and the scroller pads its own end with it).
 *
 * Each shown layer writes its own part, keyed by an owner token; the variable
 * on the document root is the TALLEST part on its edge, never the sum: two
 * bars on one edge overlap, so the last row must clear the taller one. With no
 * part left the variable is removed, so a page's `0px` fallback applies.
 */
const parts: Record<FixedLayerEdge, Map<symbol, number>> = {
  bottom: new Map(),
  top: new Map(),
};

function publish(edge: FixedLayerEdge): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const heights = [...parts[edge].values()];
  if (heights.length === 0) root.style.removeProperty(FIXED_LAYER_ROOM_VAR[edge]);
  else root.style.setProperty(FIXED_LAYER_ROOM_VAR[edge], `${Math.max(...heights)}px`);
}

/** Set (px) or clear (`null`) one layer's part of its edge's room. */
export function setFixedLayerRoom(edge: FixedLayerEdge, owner: symbol, height: number | null): void {
  if (height === null) parts[edge].delete(owner);
  else parts[edge].set(owner, height);
  publish(edge);
}
