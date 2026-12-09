/**
 * Where an OPENED dock lands so that it covers no control of the page.
 *
 * The folded tab rests halfway down an edge and opens where it is, and from there the opened button, its "+N"
 * and its "−" can cover a control that sits at that height (a column of row menus, a switch, a sort header).
 * ADR 0121 lets an overlay cover content but never leave a control out of reach (U5), and takes no room from
 * the page, so the dock moves instead: once, when it opens, along its own edge, to the nearest height at which
 * none of its drawn parts has a control under it. The reader can still drag it anywhere; the nudge is for this
 * opening only, as a drag of the opened dock is (`use-dock-spot.ts`). FUT-6400.
 */
import { useLayoutEffect, type RefObject } from 'react';

import { EDGE_GAP_PX, RESTING_SPAN_PX } from './use-dock-drag';
import type { AttentionDockPosition } from './preferences';

/** What a person taps or types into: a control a covering overlay would leave out of reach. */
const CONTROL =
  'button, a[href], input, select, textarea, summary, [role="button"], [role="switch"], [role="checkbox"], [role="menuitem"], [role="tab"], [role="link"], [tabindex]:not([tabindex="-1"])';

/** How far one try moves, and how much of the screen's foot stays out of reach (a host's bottom bar). */
const STEP_PX = 8;
const FOOT_PX = 96;

interface Disc {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** The dock's drawn parts are all round: a disc each, from its box. */
function drawnParts(dock: HTMLElement): Disc[] {
  return Array.from(dock.querySelectorAll<HTMLElement>('button, [data-ui-overlay]'))
    .map((part) => part.getBoundingClientRect())
    .filter((rect) => rect.width > 0 && rect.height > 0)
    .map((rect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, r: Math.min(rect.width, rect.height) / 2 }));
}

/** The page's controls that are on screen, as boxes: the dock's own are not the page's. */
function pageControls(dock: HTMLElement): DOMRect[] {
  return Array.from(document.querySelectorAll<HTMLElement>(CONTROL))
    .filter((element) => !dock.contains(element))
    .map((element) => element.getBoundingClientRect())
    .filter((rect) => rect.width >= 4 && rect.height >= 4 && rect.bottom > 0 && rect.top < window.innerHeight)
    .filter((rect) => rect.right > 0 && rect.left < window.innerWidth);
}

/** How far (px) the disc reaches into the box: 0 when it only misses or touches. */
function depth(disc: Disc, rect: DOMRect, dy: number): number {
  const nearX = Math.min(rect.right, Math.max(rect.left, disc.x));
  const nearY = Math.min(rect.bottom, Math.max(rect.top, disc.y + dy));
  return Math.max(0, disc.r - Math.hypot(disc.x - nearX, disc.y + dy - nearY));
}

/**
 * What the dock would cost at `dy` below where it is: a control with its centre under a part is out of reach
 * (U5 reads the centre), and weighs a thousand; a control only grazed is still tappable, and weighs how many
 * pixels the deepest part reaches into it.
 */
function costAt(parts: readonly Disc[], controls: readonly DOMRect[], dy: number): number {
  let cost = 0;
  for (const rect of controls) {
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    if (parts.some((part) => (part.x - cx) ** 2 + (part.y + dy - cy) ** 2 < part.r ** 2)) cost += 1000;
    else cost += Math.max(...parts.map((part) => depth(part, rect, dy)));
  }
  return cost;
}

/**
 * The shift, along the edge, to the nearest height where the parts cost least; 0 when they cost nothing where
 * the dock is. Where no height is clear (a table whose row controls run the whole column) it is the height that
 * leaves every control's centre free, or failing that the fewest.
 */
export function clearShift(dock: HTMLElement): number {
  const parts = drawnParts(dock);
  const controls = pageControls(dock);
  if (parts.length === 0 || controls.length === 0) return 0;
  const top = Math.min(...parts.map((part) => part.y - part.r));
  const bottom = Math.max(...parts.map((part) => part.y + part.r));
  const here = costAt(parts, controls, 0);
  if (here === 0) return 0;
  const lowest = EDGE_GAP_PX / 2 - top;
  const highest = window.innerHeight - FOOT_PX - bottom;
  let best = { dy: 0, cost: here };
  for (let reach = STEP_PX; reach <= Math.max(Math.abs(lowest), Math.abs(highest)); reach += STEP_PX) {
    for (const dy of [-reach, reach]) {
      if (dy < lowest || dy > highest) continue;
      const cost = costAt(parts, controls, dy);
      if (cost === 0) return dy;
      if (cost < best.cost) best = { dy, cost };
    }
  }
  return best.dy;
}

/**
 * Once, as the dock mounts (and again after the page has painted, since its rows may still be arriving):
 * if its parts cover a control, move it along its edge to where they do not.
 */
export function useClearOfControls(
  ref: RefObject<HTMLElement | null>,
  side: 'left' | 'right',
  onClear: ((position: AttentionDockPosition) => void) | undefined,
): void {
  useLayoutEffect(() => {
    const dock = ref.current;
    if (!dock || !onClear) return undefined;
    const move = (): void => {
      const dy = clearShift(dock);
      if (dy === 0) return;
      const top = dock.getBoundingClientRect().top + dy;
      const y = (top - EDGE_GAP_PX / 2) / Math.max(1, window.innerHeight - RESTING_SPAN_PX);
      onClear({ side, y: Math.min(1, Math.max(0, y)) });
    };
    move();
    const frame = window.requestAnimationFrame(move);
    return () => window.cancelAnimationFrame(frame);
    // Once per opening: the dock mounts when the tab opens and unmounts when it folds.
  }, []);
}
