/**
 * A row the buyer just chose opens what it asks for (the troco chips, the
 * card's fields) — and on a phone the list's bar is pinned over the bottom of
 * the screen, its height whatever the host's lines, the chosen way's discount
 * and the host's notes make it. The opened row is scrolled clear of the bar
 * as MEASURED, never a guessed height: a control under the bar cannot be
 * tapped, and the bar's own reason would point at it (FUT-4416 UI review).
 */

import { revealFocusIn } from "./bar-fit";

/** The part of a box this needs — a `DOMRect` fits. */
export interface RowBox {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** The space kept between the opened row and the bar, on the theme's 8px grid. */
export const ROW_TO_BAR_GAP = 8;

/**
 * How much of the bottom of a viewport `viewportHeight` tall the bar hides
 * over `row`, in px: 0 when there is no bar, when it sits beside the row (the
 * computer's "Resumo do pedido" column), or when it is below the screen.
 */
export function barClearance(row: RowBox, bar: RowBox | null, viewportHeight: number): number {
  if (!bar) return 0;
  const beside = bar.right <= row.left || bar.left >= row.right;
  if (beside || bar.top >= viewportHeight) return 0;
  return Math.max(0, viewportHeight - Math.max(bar.top, 0));
}

/** The list's bar: the host's pinned `ActionBar`, or the column's block. */
function barOf(doc: Document): HTMLElement | null {
  return doc.querySelector<HTMLElement>('[data-testid="list-pay-bar"]');
}

/** The row's box, or null where there is nothing to scroll: no row, no scrolling, or no layout (jsdom, a hidden row). */
function laidOutBox(row: HTMLElement | null): DOMRect | null {
  if (!row || typeof row.scrollIntoView !== "function") return null;
  const box = row.getBoundingClientRect();
  return box.width === 0 && box.height === 0 ? null : box;
}

/** Where an element sits against the list's bar: its box, the screen's height and what the bar hides of it. */
interface BarPlacement {
  box: DOMRect;
  viewportHeight: number;
  /** {@link barClearance} of the bar as it is measured now. */
  clearance: number;
}

/**
 * The ONE measure of the list's bar against `element` (FUT-7610, FUT-7620):
 * how much of the bottom of the screen the bar hides over it, measured now —
 * never a fixed margin, since the bar is as tall as the CPF block, the host's
 * lines and its notes make it. `viewportHeight` defaults to the element's
 * window's. Null where there is no layout (jsdom, a host's own tests).
 */
export function placeAgainstBar(element: HTMLElement | null, viewportHeight?: number): BarPlacement | null {
  const box = laidOutBox(element);
  if (!element || !box) return null;
  const height = viewportHeight ?? element.ownerDocument.defaultView?.innerHeight;
  if (height === undefined) return null;
  const bar = barOf(element.ownerDocument);
  return { box, viewportHeight: height, clearance: barClearance(box, bar?.getBoundingClientRect() ?? null, height) };
}

/** Whether the element, gap included, fits in the room the bar leaves above it. */
export function fitsAboveBar(at: BarPlacement): boolean {
  return at.box.bottom - at.box.top + ROW_TO_BAR_GAP <= at.viewportHeight - at.clearance;
}

/**
 * Scroll `element` into view clear of the bar, as `at` measured it: its
 * bottom, gap included, above the bar's top (no scroll for one already there)
 * — or its top at the top of the screen, for one taller than the room above
 * the bar or one whose top is above the screen. `behavior` is passed on only
 * when given.
 */
export function scrollClearOfBar(element: HTMLElement, at: BarPlacement, behavior?: ScrollBehavior): void {
  const how = behavior ? { behavior } : {};
  // From above, `nearest` measures the box with its scroll margin — and the
  // page's own scroll padding for a pinned bar — and a box that outgrows the
  // screen that way is aligned by its BOTTOM: the bar's nudge to a row far up
  // the list left its label above the screen (FUT-7610 R5).
  if (!fitsAboveBar(at) || at.box.top < 0) {
    element.scrollIntoView({ block: "start", ...how });
    return;
  }
  const previous = element.style.scrollMarginBottom;
  element.style.scrollMarginBottom = `${at.clearance + ROW_TO_BAR_GAP}px`;
  element.scrollIntoView({ block: "nearest", ...how });
  element.style.scrollMarginBottom = previous;
}

/** What {@link revealRow} is told about the press. */
interface RevealOptions {
  /**
   * The choice put the buyer in a field of the bar — the row's own field, the
   * CPF after Pix. Only then is the focus in the bar brought back into view
   * after the row: a focus the buyer left there before tapping another row is
   * not the row's, and scrolling back to it undid the row's reveal (FUT-7620).
   */
  focusAsked?: boolean;
  /** The screen's height; defaults to the row's window's. */
  viewportHeight?: number;
}

/**
 * Scroll `row` into view clear of the bar ({@link scrollClearOfBar}), then —
 * when the choice asked for it — the focus in the bar. Absent where there is
 * no layout (jsdom, a host's own tests): nothing.
 */
export function revealRow(row: HTMLElement | null, options: RevealOptions = {}): void {
  const at = placeAgainstBar(row, options.viewportHeight);
  if (!row || !at) return;
  scrollClearOfBar(row, at);
  // The focus a choice put in the bar (the CPF after Pix) is what the buyer
  // types next: with the bar in the page flow the row's scroll can push it
  // below the fold, so it is brought back last (FUT-7560 R3 U3-1) — only then.
  const bar = barOf(row.ownerDocument);
  if (bar && options.focusAsked === true) revealFocusIn(bar);
}

/** How long after a press (or a refusal) the element is kept clear while the bar settles. */
export const SETTLE_MS = 1_000;

/** When each row was last opened by the buyer's own press (a `Date.now()`), for {@link insideRowJustOpened}. */
const openedByBuyer = new WeakMap<Element, number>();

/** Record that the buyer just pressed `row` open: for `SETTLE_MS`, the row's reveal owns the scroll. */
export function markOpenedByBuyer(row: Element): void {
  openedByBuyer.set(row, Date.now());
}

/**
 * Whether `element` sits inside a row the buyer opened less than `SETTLE_MS`
 * ago. A refusal moves into the row the buyer chooses after it (Pix after a
 * refused card) and is drawn there again; that row's reveal places the row —
 * by its top when it is taller than the room above the bar — and a scroll of
 * the notice inside it would push the chosen row's label off the screen
 * (FUT-7610 R5).
 */
export function insideRowJustOpened(element: Element): boolean {
  const now = Date.now();
  for (let node = element.parentElement; node; node = node.parentElement) {
    const at = openedByBuyer.get(node);
    if (at !== undefined && now - at < SETTLE_MS) return true;
  }
  return false;
}

/** What `keepClearOfBar` needs of the browser — faked in its tests. */
export interface SettleDeps {
  /** Call `onResize` whenever one of `targets` changes size; returns the disconnect. */
  observe: (targets: readonly Element[], onResize: () => void) => () => void;
  /** Call `done` once after `ms`; returns the cancel. */
  after: (ms: number, done: () => void) => () => void;
  /** Call `scrolled` on the buyer's own next scroll (wheel, touch, keys); returns the removal. */
  onUserScroll: (scrolled: () => void) => () => void;
  /**
   * Call `ended` each time a scroll of the page ends (`scrollend`); returns
   * the removal. Absent, or never fired by a browser without the event: the
   * check runs at the end of `SETTLE_MS` alone.
   */
  onScrollEnd?: (ended: () => void) => () => void;
}

/**
 * Whether the bar, as measured now, still covers `element`: its bottom (gap
 * included) below the bar's top, or its top above the screen. Only for an
 * element that fits in the room above the bar — a taller one is placed by its
 * top, and the refusal's lets the bar go instead.
 */
function stillCovered(at: BarPlacement): boolean {
  if (at.clearance === 0 || !fitsAboveBar(at)) return false;
  return at.box.bottom + ROW_TO_BAR_GAP > at.viewportHeight - at.clearance || at.box.top < 0;
}

/**
 * Check `element` against the bar as it is NOW and, when the bar still covers
 * it, scroll it clear at once (no smooth scroll to be cut short again). A
 * smooth scroll measured against the bar can stop short of its target — the
 * bar takes its height back in the frame the refusal is drawn, and the page's
 * re-layout ends the scroll early (FUT-7610 R4, 98 px of the refusal under the
 * bar at 320x568 on the storefront) — so the settle ends with this.
 */
function settleClearOfBar(element: HTMLElement): void {
  const at = placeAgainstBar(element);
  if (at && stillCovered(at)) scrollClearOfBar(element, at);
}

/**
 * Reveal `element` now, then again each time the bar or the element changes
 * size — the host's nudges and notes reach the bar a render or more after the
 * press — and check it clear of the bar ({@link settleClearOfBar}) each time a
 * scroll ends and once more when `SETTLE_MS` passes, until the buyer scrolls
 * themselves. The ONE settle of the bar's clearance: the opened row
 * (FUT-7620) and the refusal (FUT-7610) both go through it. Returns the stop.
 */
export function keepClearOfBar(element: HTMLElement, reveal: () => void, deps: SettleDeps): () => void {
  const bar = barOf(element.ownerDocument);
  const ends: (() => void)[] = [];
  let live = true;
  const stop = (): void => {
    if (!live) return;
    live = false;
    ends.forEach((end) => end());
  };
  const settle = (): void => {
    if (live) settleClearOfBar(element);
  };
  reveal();
  ends.push(deps.observe(bar ? [element, bar] : [element], () => (live ? reveal() : undefined)));
  if (deps.onScrollEnd) ends.push(deps.onScrollEnd(settle));
  ends.push(
    deps.after(SETTLE_MS, () => {
      settle();
      stop();
    }),
  );
  ends.push(deps.onUserScroll(stop));
  return stop;
}

/** The buyer's own scrolling: these, never the `scroll` event the reveal itself causes. */
const USER_SCROLL_EVENTS = ["wheel", "touchmove", "keydown"] as const;

/** `SettleDeps` for a real window; a missing `ResizeObserver` observes nothing. */
export function browserSettleDeps(view: Window): SettleDeps {
  return {
    observe: (targets, onResize) => {
      const Observer = (view as Window & { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
      if (typeof Observer !== "function") return () => undefined;
      const observer = new Observer(onResize);
      targets.forEach((target) => observer.observe(target));
      return () => observer.disconnect();
    },
    after: (ms, done) => {
      const timer = view.setTimeout(done, ms);
      return () => view.clearTimeout(timer);
    },
    onUserScroll: (scrolled) => {
      USER_SCROLL_EVENTS.forEach((type) => view.addEventListener(type, scrolled, { capture: true, passive: true }));
      return () => USER_SCROLL_EVENTS.forEach((type) => view.removeEventListener(type, scrolled, { capture: true }));
    },
    onScrollEnd: (ended) => {
      // Captured on the window: the page's `scrollend` is fired at the document.
      view.addEventListener("scrollend", ended, { capture: true, passive: true });
      return () => view.removeEventListener("scrollend", ended, { capture: true });
    },
  };
}
