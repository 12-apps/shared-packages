/**
 * Where an OPENED dock lands so that it covers no control of the page.
 *
 * The folded tab rests halfway down an edge and opens where it is, and from there the opened button, its "+N"
 * and its "−" can cover a control that sits at that height (a column of row menus, a switch, a sort header).
 * ADR 0121 lets an overlay cover content but never leave a control out of reach (U5), and takes no room from
 * the page, so the dock moves instead: once, when it opens, along its own edge, to the nearest height at which
 * none of its drawn parts has a control under it. The reader can still drag it anywhere; the nudge is for this
 * opening only, as a drag of the opened dock is (`use-dock-spot.ts`).
 */
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

import { EDGE_GAP_PX, RESTING_SPAN_PX } from './dock-geometry';
import type { AttentionDockPosition } from './preferences';

/** What a person taps or types into: a control a covering overlay would leave out of reach. */
const CONTROL =
  'button, a[href], input, select, textarea, summary, [role="button"], [role="switch"], [role="checkbox"], [role="menuitem"], [role="tab"], [role="link"], [tabindex]:not([tabindex="-1"])';

/** How much of the screen's foot stays out of reach (a host's bottom bar). */
const FOOT_PX = 96;
/** The quiet time after the page last changed before the dock is placed again. */
const SETTLE_MS = 150;
/**
 * The longest a page that never stops changing (rows streaming in, a skeleton) holds the placement back: past
 * it the dock is placed anyway, and again once the page is quiet. Without it a busy arrival kept the dock over
 * the page's controls for seconds (a product list at 390 px, reached by an in-app navigation).
 */
const MAX_WAIT_MS = 500;
/**
 * What moves a control without adding a node: a style or class that shows it (a fade, `visibility`), `hidden`,
 * and the attributes that enable it. A node added or removed is watched as well.
 */
const LAYOUT_ATTRIBUTES = ['style', 'class', 'hidden', 'aria-hidden', 'disabled', 'open'];
/** Events after which the layout may have moved with no change to the DOM: an image or a font in, a transition out. */
const LAYOUT_EVENTS = ['load', 'transitionend', 'animationend'] as const;
/** A tap on a control's centre needs this much room from a part's edge, so a part ending a pixel short still counts. */
const CENTRE_MARGIN_PX = 4;

/** A box in viewport pixels: a drawn part of the dock, or a control of the page. */
interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

const boxOf = (rect: DOMRect): Box => ({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom });

/**
 * A drawn part of the dock where it is, and, for the "−", where it lands once the dock crosses the screen's middle:
 * it hangs under the button in the top half and over it in the bottom half (`attention-host.tsx`), so a move
 * across the middle mirrors it round the button. Placing the dock with the "−" where it was left it on a header
 * control: moved up from 410 to 138, the "−" flipped from over the button to under it, onto the control.
 */
interface Part {
  readonly box: Box;
  /** The box the part takes on the other side of the button, for the "−"; absent for every other part. */
  readonly mirrored?: Box;
}

/** Where the "−" hangs now (`above`/`below` the button), when the dock has one. */
const collapsePlace = (dock: HTMLElement): string | undefined =>
  dock.querySelector<HTMLElement>('[data-testid="attention-collapse-spot"]')?.dataset.place;

/** The dock's drawn parts, each as its own box: the buttons are round, the empty note is not. */
function drawnParts(dock: HTMLElement): Part[] {
  return Array.from(dock.querySelectorAll<HTMLElement>('button, [data-ui-overlay]'))
    .map((part) => ({ part, rect: part.getBoundingClientRect() }))
    .filter(({ rect }) => rect.width > 0 && rect.height > 0)
    .map(({ part, rect }) => {
      const box = boxOf(rect);
      const anchor = part.closest<HTMLElement>('[data-testid="attention-collapse-spot"]')?.parentElement;
      if (!anchor) return { box };
      const { top, bottom } = anchor.getBoundingClientRect();
      return { box, mirrored: { ...box, top: top + bottom - box.bottom, bottom: top + bottom - box.top } };
    });
}

/** The spot's `y` for a dock whose box starts at `top`: the inverse of what `useClearOfControls` reports. */
const spotY = (top: number): number =>
  Math.min(1, Math.max(0, (top - EDGE_GAP_PX / 2) / Math.max(1, window.innerHeight - RESTING_SPAN_PX)));

/** The parts' boxes once the dock is `dy` below where it is: the "−" on the side it takes at that height. */
function partsAt(parts: readonly Part[], place: string | undefined, dockTop: number, dy: number): Box[] {
  // The host hangs the "−" under the button in the top half (`y <= 0.5`), over it below.
  const flips = dy !== 0 && place !== undefined && (spotY(dockTop + dy) <= 0.5 ? 'below' : 'above') !== place;
  return parts.map(({ box, mirrored }) => (flips && mirrored ? mirrored : box));
}

/** True when a tap at the control's centre would reach it (or something inside it), the dock aside. */
function reachable(element: HTMLElement, rect: DOMRect): boolean {
  if (typeof document.elementsFromPoint !== 'function') return true;
  const stack = document.elementsFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
  return stack.length === 0 || stack.some((hit) => hit === element || element.contains(hit));
}

/**
 * True when the page draws the control and a tap there is meant for it: it is reached, or the page holds it inert
 * (`pointer-events: none`) while it loads, which no tap point finds but a tap reaches a moment later. Counting it
 * only once it woke left the dock over a list's row switches, so a tap meant for one folded the dock.
 */
function counted(element: HTMLElement, rect: DOMRect): boolean {
  const style = window.getComputedStyle(element);
  return style.visibility !== 'hidden' && (style.pointerEvents === 'none' || reachable(element, rect));
}

/** The page's controls that are on screen and tappable, or soon will be, as boxes: the dock's own are not the page's. */
function pageControls(dock: HTMLElement): Box[] {
  return Array.from(document.querySelectorAll<HTMLElement>(CONTROL))
    .filter((element) => !dock.contains(element))
    .map((element) => ({ element, rect: element.getBoundingClientRect() }))
    .filter(({ rect }) => rect.width >= 4 && rect.height >= 4 && rect.bottom > 0 && rect.top < window.innerHeight)
    .filter(({ rect }) => rect.right > 0 && rect.left < window.innerWidth)
    .filter(({ element, rect }) => counted(element, rect))
    .map(({ rect }) => boxOf(rect));
}

/** How far the two boxes overlap, in px along the shorter side: 0 when they only miss or touch. */
function overlap(part: Box, control: Box, dy: number): number {
  const across = Math.min(part.right, control.right) - Math.max(part.left, control.left);
  const down = Math.min(part.bottom + dy, control.bottom) - Math.max(part.top + dy, control.top);
  return across > 0 && down > 0 ? Math.min(across, down) : 0;
}

/**
 * What the dock would cost at `dy` below where it is. A control with its centre under a part is out of reach
 * (U5 reads the centre) and weighs a thousand; one only overlapped is still tappable, and weighs how many
 * pixels the deepest part reaches into it.
 */
function costAt(parts: readonly Box[], controls: readonly Box[], dy: number): number {
  let cost = 0;
  for (const control of controls) {
    const cx = (control.left + control.right) / 2;
    const cy = (control.top + control.bottom) / 2;
    const under = parts.some((part) => cx >= part.left - CENTRE_MARGIN_PX &&
        cx <= part.right + CENTRE_MARGIN_PX &&
        cy >= part.top + dy - CENTRE_MARGIN_PX &&
        cy <= part.bottom + dy + CENTRE_MARGIN_PX);
    cost += under ? 1000 : Math.max(...parts.map((part) => overlap(part, control, dy)));
  }
  return cost;
}

/**
 * The shifts worth trying: where a part's edge meets a control's edge, which is where the cost can bottom out. The
 * parts' edges are a handful of distinct heights (three parts, the "−" on either side), so each control adds a few.
 */
function candidates(parts: readonly Box[], controls: readonly Box[], lowest: number, highest: number): number[] {
  const bottoms = Array.from(new Set(parts.map((part) => part.bottom)));
  const tops = Array.from(new Set(parts.map((part) => part.top)));
  const shifts = new Set<number>([0, lowest, highest]);
  controls
    .flatMap((control) => [...bottoms.map((edge) => control.top - edge), ...tops.map((edge) => control.bottom - edge)])
    .forEach((dy) => shifts.add(dy));
  return Array.from(shifts)
    .filter((dy) => dy >= lowest && dy <= highest)
    .sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
}

/**
 * The shift, along the edge, to the nearest height where the parts cost least; 0 when they cost nothing where
 * the dock is, or no height does better. Where no height is clear (a table whose row controls run the whole
 * column) it is the height that leaves every control's centre free, or failing that the least overlap.
 */
function clearShift(dock: HTMLElement): number {
  const parts = drawnParts(dock);
  const controls = pageControls(dock);
  if (parts.length === 0 || controls.length === 0) return 0;
  const place = collapsePlace(dock);
  const dockTop = dock.getBoundingClientRect().top;
  const every = parts.flatMap(({ box, mirrored }) => (mirrored ? [box, mirrored] : [box]));
  const top = Math.min(...every.map((part) => part.top));
  const bottom = Math.max(...every.map((part) => part.bottom));
  const here = costAt(partsAt(parts, place, dockTop, 0), controls, 0);
  if (here === 0) return 0;
  let best = { dy: 0, cost: here };
  for (const dy of candidates(every, controls, EDGE_GAP_PX / 2 - top, window.innerHeight - FOOT_PX - bottom)) {
    const cost = costAt(partsAt(parts, place, dockTop, dy), controls, dy);
    if (cost < best.cost) best = { dy, cost };
    if (cost === 0) break;
  }
  return best.dy;
}

/**
 * Places the opened dock off the page's controls, as it mounts and again whenever the page changes under it:
 * a route (rows replaced), a resize, rows arriving late. Not while the reader holds it, and not at all after
 * they have: a drag is theirs for this opening.
 *
 * Give the ref it answers to the dock. `use-clear-of-controls.native.ts` is the phone's.
 */
export function useClearOfControls(
  side: 'left' | 'right',
  onClear: ((position: AttentionDockPosition) => void) | undefined,
): (dock: unknown) => void {
  const ref = useRef<HTMLElement | null>(null);
  // The latest handler and side, read when a placement runs rather than when the effect was set up.
  const latest = useRef({ side, onClear });
  latest.current = { side, onClear };
  const place = (dock: HTMLElement): void => {
    const dy = clearShift(dock);
    const { side: edge, onClear: report } = latest.current;
    if (dy === 0 || !report) return;
    report({ side: edge, y: spotY(dock.getBoundingClientRect().top + dy) });
  };
  useLayoutEffect(() => {
    const dock = ref.current;
    if (dock && onClear) place(dock);
    // Once per opening: the dock mounts when the tab opens and unmounts when it folds.
  }, []);
  useEffect(() => {
    const dock = ref.current;
    if (!dock || !onClear) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // When the first change of a busy spell came: the placement waits for quiet, but never past MAX_WAIT_MS of it.
    let since: number | undefined;
    let taken = false;
    const run = (): void => {
      timer = undefined;
      since = undefined;
      if (!taken) place(dock);
    };
    const settle = (): void => {
      if (taken) return;
      const now = Date.now();
      if (since === undefined) {
        // The first change of a spell places the dock there and then, in the frame the rows paint: waiting for
        // quiet first left it over a table's first row menu for 0.4 s after the rows came. The spell's
        // last change places it again, once the page has settled.
        since = now;
        place(dock);
      }
      if (timer !== undefined) clearTimeout(timer);
      // A page busy loading starves timers for seconds (measured: 2.5 s with no placement while 500 changes came
      // in), so a change heard past the longest wait places the dock there and then.
      if (now - since >= MAX_WAIT_MS) {
        run();
        return;
      }
      timer = setTimeout(run, Math.min(SETTLE_MS, since + MAX_WAIT_MS - now));
    };
    // The reader's hand on the dock ends the nudging for this opening, so a drag is never undone under them.
    const take = (): void => {
      taken = true;
      if (timer !== undefined) clearTimeout(timer);
    };
    dock.addEventListener('pointerdown', take);
    const watch = typeof MutationObserver === 'function' ? new MutationObserver(settle) : undefined;
    watch?.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: LAYOUT_ATTRIBUTES });
    // `load` does not bubble: it is heard on the way down.
    for (const name of LAYOUT_EVENTS) document.addEventListener(name, settle, true);
    const fonts = typeof document.fonts?.addEventListener === 'function' ? document.fonts : undefined;
    fonts?.addEventListener('loadingdone', settle);
    window.addEventListener('resize', settle);
    window.addEventListener('popstate', settle);
    settle();
    return () => {
      if (timer !== undefined) clearTimeout(timer);
      watch?.disconnect();
      for (const name of LAYOUT_EVENTS) document.removeEventListener(name, settle, true);
      fonts?.removeEventListener('loadingdone', settle);
      dock.removeEventListener('pointerdown', take);
      window.removeEventListener('resize', settle);
      window.removeEventListener('popstate', settle);
    };
  }, []);
  return useCallback((dock: unknown) => {
    ref.current = dock instanceof HTMLElement ? dock : null;
  }, []);
}
