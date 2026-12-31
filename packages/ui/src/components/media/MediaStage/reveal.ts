/**
 * After a start the player draws its own title bar, channel, "more videos" and
 * share buttons over the picture, even with `controls: 0`, and takes them away by
 * itself. Measured on a real video (Chromium, 2026-12): they stayed for 3 to 4 s
 * after the first PLAYING state. The poster stays over the player for this long
 * after each start, so the viewer never sees them.
 */
const OVERLAY_SETTLE_MS = 4500;
/** A playhead that has not moved for this long is a stopped picture: the poster goes up. Shorter is a hiccup, and the player stays. */
const STILL_MS = 1500;

export interface Reveal {
  /** The player plays, or it stopped: a stop hides it at once. */
  setPlaying: (next: boolean) => void;
  /** The playhead was seen to move. */
  moved: () => void;
  /** The playhead was seen where it was, or the player says that it buffers. */
  still: () => void;
  dispose: () => void;
}

/**
 * What the slot shows is not what the player says: the two differ for OVERLAY_SETTLE_MS after every start,
 * the first and each pass of the loop (YouTube draws its title bar and a pause button for 3 to 4 s each time),
 * and while the picture stands still for longer than a hiccup. The settle counts only while the playhead moves.
 */
export function createReveal(onPlaying: ((playing: boolean) => void) | undefined, isDone: () => boolean): Reveal {
  let playing = false;
  let revealed = false;
  /** What is left of the settle, and since when it runs (`null`: held). */
  let left = OVERLAY_SETTLE_MS;
  let runningSince: number | null = null;
  let movedAt = 0;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;

  const reveal = (next: boolean): void => {
    if (isDone() || revealed === next) return;
    revealed = next;
    onPlaying?.(next);
  };
  const run = (): void => {
    if (revealed || runningSince !== null) return;
    runningSince = Date.now();
    settleTimer = setTimeout(() => {
      runningSince = null;
      reveal(true);
    }, left);
  };
  /** Stops the count at the last time the playhead was seen to move. */
  const hold = (): void => {
    clearTimeout(settleTimer);
    if (runningSince !== null) left -= Math.max(0, movedAt - runningSince);
    runningSince = null;
  };
  const startOver = (): void => {
    hold();
    left = OVERLAY_SETTLE_MS;
  };

  return {
    setPlaying(next: boolean): void {
      if (isDone() || playing === next) return;
      playing = next;
      startOver();
      movedAt = Date.now();
      if (next) run();
      else reveal(false);
    },
    moved(): void {
      if (isDone() || !playing) return;
      movedAt = Date.now();
      run();
    },
    still(): void {
      if (isDone() || !playing) return;
      hold();
      if (Date.now() - movedAt < STILL_MS) return;
      startOver();
      reveal(false);
    },
    dispose(): void {
      clearTimeout(settleTimer);
    },
  };
}
