import * as React from 'react';

/** The share of its own size a fitted line is drawn at; 1 as the styles state it. */
export const FIT = '--ui-text-fit';
/** The width the line asks for while it is drawn smaller: its own at full size. */
export const FIT_WIDTH = '--ui-text-fit-width';

/** A smaller size is a hair wider or narrower than its share (hinting, tracking): the passes that settle it. */
const PASSES = 3;

const overflows = (el: HTMLElement): boolean => el.scrollWidth > el.clientWidth;

/**
 * Draws the line at its own size, and only where it runs past its box, smaller.
 * The box goes on asking for the line's width at full size (never more than its
 * parent has), so a smaller line neither moves what sits beside it nor hides
 * from the box that it has grown. That width is held in `em` of the full size,
 * so it follows the reader's text size as the line does.
 */
function fit(el: HTMLElement): void {
  el.style.removeProperty(FIT);
  el.style.removeProperty(FIT_WIDTH);
  // A box with no width yet has no size to offer: written from it, the line and the
  // width it holds are both 0px, and a box that never grows is never measured again.
  if (el.clientWidth === 0 || !overflows(el)) return;
  // Read before any share is written: the size the styles state.
  const size = parseFloat(getComputedStyle(el).fontSize);
  el.style.setProperty(FIT_WIDTH, `calc(${el.scrollWidth / size}em / var(${FIT}))`);
  let share = 1;
  for (let pass = 0; pass < PASSES && overflows(el); pass += 1) {
    // Rounded down, so the line is never the fraction of a px too wide, and never to 0, which would lose it for good.
    share = Math.max(1, Math.floor(((share * el.clientWidth) / el.scrollWidth) * 1000)) / 1000;
    el.style.setProperty(FIT, String(share));
  }
}

/**
 * `fitLine`: the ref of the line to fit. It is measured before the paint on
 * every render, so the first size a reader sees is the one that fits, and again
 * when its box changes width or the page's fonts arrive.
 */
export function useFitLine(): React.RefObject<HTMLElement | null> {
  const ref = React.useRef<HTMLElement | null>(null);
  React.useLayoutEffect(() => {
    if (ref.current) fit(ref.current);
  });
  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    let live = true;
    let frame = 0;
    const schedule = (): void => {
      if (!live) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => fit(el));
    };
    const box = new ResizeObserver(schedule);
    box.observe(el);
    void el.ownerDocument.fonts?.ready.then(schedule);
    return () => {
      live = false;
      box.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  return ref;
}
