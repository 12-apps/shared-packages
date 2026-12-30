/** The shortest stall window: below it a healthy clip, whose `timeupdate` comes every 250 ms or so, would fail. */
const MIN_STALL_MS = 1000;
/** The longest `setTimeout` delay; above it the engine fires at once. */
const MAX_STALL_MS = 2_147_483_647;

/** Whether anyone can see the screen: the page on the web, the app on a device. */
export interface ScreenSight {
  hidden: () => boolean;
  /** Calls `onChange` when it may have changed; returns what stops it. */
  watch: (onChange: () => void) => () => void;
}

/**
 * The window the clock really uses. A value that is not a finite positive number
 * turns the stall signal OFF: `null`. A positive one is held to `MIN_STALL_MS`
 * to `MAX_STALL_MS`. Never a reason to drop a healthy clip.
 */
function normalizeStallMs(value: number): number | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.min(MAX_STALL_MS, Math.max(MIN_STALL_MS, value));
}

export interface StallClock {
  /** Counts a full window from now, replacing one already running. Does nothing while nobody can see the screen. */
  arm: () => void;
  /** Stops counting and watching. */
  dispose: () => void;
}

/**
 * The one stall clock, for a video, a still and a player. While the screen is
 * hidden nothing is counted; when it is back `onVisible` runs and a full window
 * starts afresh. `stallMs` is read each time it is armed, so a host can change it
 * without restarting playback.
 */
export function createStallClock(
  sight: ScreenSight,
  stallMs: number | (() => number),
  onStall: () => void,
  onVisible?: () => void,
): StallClock {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = (): void => {
    clearTimeout(timer);
    if (sight.hidden()) return;
    const ms = normalizeStallMs(typeof stallMs === 'function' ? stallMs() : stallMs);
    if (ms !== null) timer = setTimeout(onStall, ms);
  };
  const unwatch = sight.watch(() => {
    if (sight.hidden()) {
      clearTimeout(timer);
      return;
    }
    onVisible?.();
    arm();
  });
  return {
    arm,
    dispose: () => {
      clearTimeout(timer);
      unwatch();
    },
  };
}
