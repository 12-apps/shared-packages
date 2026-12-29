/** One vertical scroller, and where it stood at the tap. */
type Stood = readonly [Element, number];

/**
 * Where the page was at the reader's last tap or key press: ONE record for the
 * document. A surface drawn with the answer to a tap mounts long after it, so a
 * record of its own would start from wherever the reader had scrolled to.
 */
const lastTap: { scrollY: number | null; scrollers: readonly Stood[]; listening: boolean } = {
  scrollY: null,
  scrollers: [],
  listening: false,
};

/** A drawer's body or a list with a scroll of its own moves without the window. */
function scrollersAround(target: EventTarget | null): Stood[] {
  const found: Stood[] = [];
  for (let at = target instanceof Element ? target.parentElement : null; at !== null; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if (overflowY === 'auto' || overflowY === 'scroll') found.push([at, at.scrollTop]);
  }
  return found;
}

function noteTap({ target }: Event): void {
  lastTap.scrollY = window.scrollY;
  lastTap.scrollers = scrollersAround(target);
}

/** Lengths under a pixel are a browser's rounding at a zoom, not a scroll. */
const moved = (now: number, then: number): boolean => Math.abs(now - then) > 1;

function scrolledSinceTap(): boolean {
  if (lastTap.scrollY === null) return false;
  return moved(window.scrollY, lastTap.scrollY) || lastTap.scrollers.some(([at, top]) => moved(at.scrollTop, top));
}

/**
 * On the way down, so a control that stops the event still counts; and `click`
 * too, which is all that a screen reader or a form's Enter sends.
 */
function listen(): void {
  if (lastTap.listening || typeof document === 'undefined') return;
  lastTap.listening = true;
  for (const type of ['pointerdown', 'click', 'keydown']) document.addEventListener(type, noteTap, true);
}

// With the import, so that a tap made before anything calls the hook is heard.
listen();

/** Answers whether the reader has scrolled since their last tap or key press; `false` before the first. Stable. */
export function useScrolledSinceTap(): () => boolean {
  listen();
  return scrolledSinceTap;
}
