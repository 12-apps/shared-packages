/** The longest a timer holds, in ms. Asked for longer (`Infinity` too), it fires at once instead of late. */
const LONGEST_TIMER_MS = 2 ** 31 - 1;

/** A duration no timer can hold: its toast has no time limit. */
export const outlastsTimer = (duration: number | undefined): boolean =>
  duration !== undefined && duration > LONGEST_TIMER_MS;

/** How long a toast stays, in ms; `null` for one that stays until it is dismissed. */
export const lifetimeOr = (
  { persistent, duration }: { persistent?: boolean; duration?: number },
  unnamed: number,
): number | null =>
  persistent || duration === 0 || outlastsTimer(duration) ? null : (duration ?? unnamed);
