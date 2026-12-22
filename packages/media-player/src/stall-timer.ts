/** The shortest stall window: below it a healthy clip, whose `timeupdate` comes every 250 ms or so, would fail. */
const MIN_STALL_MS = 1000;
/** The longest `setTimeout` delay; above it the engine fires at once. */
const MAX_STALL_MS = 2_147_483_647;

/**
 * The window the timer really uses. A value that is not a finite positive number
 * (0, a negative, NaN, Infinity) turns the stall signal OFF: `null`. A positive
 * one is held to `MIN_STALL_MS` to `MAX_STALL_MS`. Never a reason to drop a
 * healthy clip.
 */
function normalizeStallMs(value: number): number | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.min(MAX_STALL_MS, Math.max(MIN_STALL_MS, value));
}

function pageHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

export interface StallTimer {
  /** Counts a full window from now (replacing a window already running). Does nothing while the page is hidden. */
  arm: () => void;
  /** Stops counting. */
  clear: () => void;
  /** Stops counting and stops listening to the page. */
  dispose: () => void;
}

/**
 * The one stall clock, for a video and for an image: the window's range rules
 * (`normalizeStallMs`) and the hidden-page rule live here once. While the page is
 * hidden nothing is counted; when it is visible again `onVisible` runs and a full
 * window starts afresh.
 */
export function createStallTimer(
  stallMs: number | (() => number),
  onStall: () => void,
  onVisible?: () => void,
): StallTimer {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clear = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  const arm = (): void => {
    clear();
    if (pageHidden()) return;
    const ms = normalizeStallMs(typeof stallMs === 'function' ? stallMs() : stallMs);
    if (ms !== null) timer = setTimeout(onStall, ms);
  };
  const onVisibility = (): void => {
    if (pageHidden()) {
      clear();
      return;
    }
    onVisible?.();
    arm();
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
  return {
    arm,
    clear,
    dispose: () => {
      clear();
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
