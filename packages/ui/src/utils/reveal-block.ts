/**
 * Scroll ONLY as much as a block needs to be read whole.
 *
 * When a step opens, or a picked option opens content inside it, the page moves
 * just far enough for that block to be read whole: its end `gap` above the
 * bottom inset (a sticky action bar); a block taller than the view puts its top
 * `gap` under the top inset (sticky chrome) instead; a block already fully in
 * view does not move the page at all. Smoothly, unless the visitor asked for
 * reduced motion.
 *
 * It replaces `scrollIntoView({ block: 'nearest' })`, which brings the block's
 * first line into view and leaves its body, and the action under it, behind a
 * pinned bar.
 *
 * The insets are the CALLER's: this module knows no bar and no CSS variable. A
 * host that publishes its bar's height reads it in a function it passes as
 * `bottomInset`, so every reveal measures the bar as it is now. The scroller is
 * the nearest scrolling ancestor, or the page.
 *
 * All lengths here are device pixels read from `getBoundingClientRect` and
 * written to `scrollBy`, so they are not theme sizes.
 */

import {
  REVEAL_SETTLE_MS,
  revealDelta,
  type RevealInset,
  type RevealOptions,
} from './reveal-block.core';

export {
  REVEAL_GAP,
  REVEAL_SETTLE_MS,
  revealDelta,
  type RevealBox,
  type RevealInset,
  type RevealOptions,
} from './reveal-block.core';

/** What {@link followBlock} adds. */
export interface FollowOptions extends RevealOptions {
  /** How long to follow the block while it settles, in ms. Default {@link REVEAL_SETTLE_MS}. */
  settleMs?: number;
  /**
   * Elements whose resize re-runs the reveal, usually the sticky bars the
   * insets measure: a bar that grows with its rows covers more of the block.
   */
  watch?: readonly (Element | null)[];
}

function inset(value: RevealInset | undefined): number {
  const px = typeof value === 'function' ? value() : (value ?? 0);
  return Number.isFinite(px) && px > 0 ? px : 0;
}

/** The nearest ancestor that scrolls vertically, or `null` for the page itself. */
function scroller(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node !== null; node = node.parentElement) {
    const { overflowY } = window.getComputedStyle(node);
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }
  return null;
}

/** Whether the visitor asked the system for less motion. */
function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/** Scroll the nearest scroller just enough for `el` to read whole. */
export function revealBlock(el: HTMLElement | null, options: RevealOptions = {}): void {
  if (el === null) return;
  const rect = el.getBoundingClientRect();
  // No box (display: none, detached, or a DOM with no layout): there is
  // nothing on screen to reveal, so nothing is measured — the ancestor walk
  // and the insets are a computed-style lookup each.
  if (rect.width === 0 && rect.height === 0) return;
  const own = scroller(el);
  const frame = own?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight };
  const view = { top: frame.top + inset(options.topInset), bottom: frame.bottom - inset(options.bottomInset) };
  const delta = revealDelta({ top: rect.top, bottom: rect.bottom }, view, options.gap);
  if (delta === 0) return;
  (own ?? window).scrollBy({ top: delta, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}

/**
 * Reveal `el` now, and again whenever it grows or a watched bar changes size
 * while it settles: a step opens on what it has, then its content arrives, and
 * a reveal measured on the first paint leaves its end under the bar.
 *
 * Stops after `settleMs`, or when the returned function is called; after that
 * the page is the visitor's to scroll.
 */
export function followBlock(el: HTMLElement | null, options: FollowOptions = {}): () => void {
  revealBlock(el, options);
  if (el === null || typeof ResizeObserver === 'undefined') return () => undefined;
  let frame = 0;
  let timer = 0;
  const again = (): void => {
    window.cancelAnimationFrame(frame);
    frame = window.requestAnimationFrame(() => revealBlock(el, options));
  };
  const observer = new ResizeObserver(again);
  observer.observe(el);
  for (const bar of options.watch ?? []) {
    if (bar) observer.observe(bar);
  }
  const stop = (): void => {
    observer.disconnect();
    window.cancelAnimationFrame(frame);
    window.clearTimeout(timer);
  };
  timer = window.setTimeout(stop, options.settleMs ?? REVEAL_SETTLE_MS);
  return stop;
}
