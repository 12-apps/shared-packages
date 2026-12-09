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

/** Samples per side of each drawn part: 5 x 5 points, so a control half covered is found, not only its centre. */
const GRID = 5;
/** How far one try moves, and how much of the screen's foot stays out of reach (a host's bottom bar). */
const STEP_PX = 8;
const FOOT_PX = 96;

function drawnParts(dock: HTMLElement): DOMRect[] {
  return Array.from(dock.querySelectorAll<HTMLElement>('button, [data-ui-overlay]'))
    .map((part) => part.getBoundingClientRect())
    .filter((rect) => rect.width > 0 && rect.height > 0);
}

/** How many distinct page controls the parts would cover if the dock moved `dy` down. */
function coveredAt(dock: HTMLElement, parts: readonly DOMRect[], dy: number): number {
  const covered = new Set<Element>();
  for (const rect of parts) {
    for (let i = 0; i < GRID; i += 1) {
      for (let j = 0; j < GRID; j += 1) {
        const x = rect.left + (rect.width * (i + 0.5)) / GRID;
        const y = rect.top + dy + (rect.height * (j + 0.5)) / GRID;
        if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) continue;
        const top = document.elementsFromPoint(x, y).find((element) => !dock.contains(element));
        const control = top?.closest(CONTROL);
        if (control && !dock.contains(control)) covered.add(control);
      }
    }
  }
  return covered.size;
}

/** The height, as a shift from where the dock is, that covers the fewest controls; 0 when it covers none. */
export function clearShift(dock: HTMLElement): number {
  const parts = drawnParts(dock);
  if (parts.length === 0) return 0;
  const top = Math.min(...parts.map((rect) => rect.top));
  const bottom = Math.max(...parts.map((rect) => rect.bottom));
  const here = coveredAt(dock, parts, 0);
  if (here === 0) return 0;
  const lowest = EDGE_GAP_PX / 2 - top;
  const highest = window.innerHeight - FOOT_PX - bottom;
  let best = { dy: 0, count: here };
  for (let reach = STEP_PX; reach <= Math.max(Math.abs(lowest), Math.abs(highest)); reach += STEP_PX) {
    for (const dy of [-reach, reach]) {
      if (dy < lowest || dy > highest) continue;
      const count = coveredAt(dock, parts, dy);
      if (count === 0) return dy;
      if (count < best.count) best = { dy, count };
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
    if (!dock || !onClear || typeof document.elementsFromPoint !== 'function') return undefined;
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
