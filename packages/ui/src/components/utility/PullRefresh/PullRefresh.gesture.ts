import type { PullRefreshBaseProps, PullRefreshTracker, PullRefreshUpdate } from './PullRefresh.base';

/**
 * Writes one frame. Custom properties and not React state: a pull moves the chip
 * on every `touchmove`, and React renders only when the phase changes.
 *
 * `dragging` turns the chip's transition off: under the finger, easing puts it a
 * frame behind.
 */
export function paintPull(chip: HTMLElement | null, distance: number, thresholdPx: number, dragging: boolean): void {
  if (chip === null) return;
  const progress = String(Math.min(1, distance / thresholdPx));
  chip.dataset.dragging = String(dragging);
  chip.style.setProperty('--pwa-ptr-y', `${distance}px`);
  chip.style.setProperty('--pwa-ptr-opacity', progress);
  chip.style.setProperty('--pwa-ptr-progress', progress);
}

export type PullGestureProps = Pick<PullRefreshBaseProps, 'refreshing' | 'onRefresh' | 'tracker' | 'thresholdPx' | 'canStart'>;

interface PullGesture {
  host: HTMLElement;
  chip: () => HTMLElement | null;
  /** The props of the last render, so a new callback never attaches the listeners again. */
  latest: { readonly current: PullGestureProps };
  setPhase: (phase: PullRefreshUpdate['phase']) => void;
}

/**
 * Listens for a pull on `host`, and returns what stops it.
 *
 * The listeners are the DOM's own: React registers `touchmove` as passive, and a
 * passive listener cannot stop the page scrolling. They are on the host, not on
 * the window, so a touch in anything portalled to the body never reaches them.
 */
export function listenForPull({ host, chip, latest, setPhase }: PullGesture): () => void {
  let tracker: PullRefreshTracker | null = null;
  let phase: PullRefreshUpdate['phase'] = 'idle';

  const show = (next: PullRefreshUpdate['phase']): void => {
    if (next === phase) return;
    phase = next;
    setPhase(next);
  };
  const settle = (): void => {
    show('idle');
    // A running refresh keeps the chip out whatever a stray touch does.
    if (!latest.current.refreshing) paintPull(chip(), 0, latest.current.thresholdPx, false);
  };
  /** Forgets the pull AND puts the chip away: one without the other strands it on screen. */
  const standDown = (): void => {
    tracker?.cancel();
    tracker = null;
    settle();
  };

  const start = (event: TouchEvent): void => {
    // A lift can be lost, when the node under the finger is unmounted: the last
    // pull is dropped first, so this touch's lift can never let it go.
    standDown();
    const touch = event.touches.length === 1 ? event.touches[0] : undefined;
    const { refreshing, canStart, tracker: given } = latest.current;
    if (refreshing || !touch || !canStart(event.target, host)) return;
    tracker = given;
    tracker.begin({ x: touch.clientX, y: touch.clientY });
  };
  const move = (event: TouchEvent): void => {
    if (tracker === null) return;
    const touch = event.touches.length === 1 ? event.touches[0] : undefined;
    // A second finger is a pinch, and zooming on a page held still is a trap.
    if (!touch || latest.current.refreshing) return standDown();
    const update = tracker.move({ x: touch.clientX, y: touch.clientY });
    if (!update.claimed) return;
    // Claimed even when it cannot be cancelled: headless Chromium sends every
    // touch that way, and refusing those refuses every pull.
    if (event.cancelable) event.preventDefault();
    show(update.phase);
    paintPull(chip(), update.distance, latest.current.thresholdPx, true);
  };
  const end = (): void => {
    const armed = (tracker?.release() ?? false) && !latest.current.refreshing;
    tracker = null;
    settle();
    if (armed) latest.current.onRefresh?.();
  };

  host.addEventListener('touchstart', start, { passive: true });
  host.addEventListener('touchmove', move, { passive: false });
  host.addEventListener('touchend', end);
  host.addEventListener('touchcancel', standDown);
  return () => {
    host.removeEventListener('touchstart', start);
    host.removeEventListener('touchmove', move);
    host.removeEventListener('touchend', end);
    host.removeEventListener('touchcancel', standDown);
    standDown();
  };
}
