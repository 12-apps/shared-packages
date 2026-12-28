/**
 * When a device copy is re-read: the server publishes a
 * HINT when the document changes, and the device re-reads on it — never on a
 * timer while the realtime channel is up.
 *
 *  - **At start** it reads once.
 *  - **On every hint** it reads.
 *  - **When the channel (re)opens** it reads: a hint published while it was
 *    down reached nobody.
 *  - **While the channel is down** — including before it first opens — it
 *    reads every `fallbackMs`. That timer is the only one, and it is disarmed
 *    the moment the channel is up.
 *  - **One read at a time.** Triggers that land while a read is running fold
 *    into ONE more read after it, so a burst of hints is two reads, not ten.
 *
 * Transport-free: the host hands in its hint subscription (its own socket, its
 * own topic, its own permissions), its read, and its timer.
 */

/** What a hint subscription tells the watcher. */
export interface HintListener {
  /** The document may have changed. */
  hint(): void;
  /** The realtime channel went up (`true`) or down (`false`). */
  status(connected: boolean): void;
}

/** Arm a repeating timer; the returned function disarms it. */
export type Every = (ms: number, run: () => void) => () => void;

export function watchForChanges(input: {
  /** Subscribe to the host's hints; the returned function unsubscribes. */
  subscribe: (listener: HintListener) => () => void;
  /** Re-read the document (and sync the copy from it). */
  refetch: () => Promise<void>;
  /** While the channel is down, how often to read anyway. */
  fallbackMs: number;
  every: Every;
  onError?: (error: unknown) => void;
}): () => void {
  const { subscribe, refetch, fallbackMs, every, onError } = input;
  let stopped = false;
  let running = false;
  let again = false;
  let connected = false;
  let disarm: (() => void) | null = null;

  const read = (): void => {
    if (stopped) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    // Through a resolved promise, so a refetch that throws synchronously is
    // caught here too and `running` still resets.
    void Promise.resolve()
      .then(refetch)
      .catch((error: unknown) => {
        if (!stopped) onError?.(error);
      })
      .finally(() => {
        running = false;
        if (again) {
          again = false;
          read();
        }
      });
  };

  const arm = (): void => {
    if (disarm === null && !stopped && !connected) disarm = every(fallbackMs, read);
  };
  const disarmTimer = (): void => {
    disarm?.();
    disarm = null;
  };

  const unsubscribe = subscribe({
    hint: read,
    status: (next) => {
      if (stopped || next === connected) return;
      connected = next;
      if (next) {
        disarmTimer();
        read();
      } else arm();
    },
  });
  // A source may report "connected" from inside `subscribe`: then the channel
  // is up (no timer) and its catch-up read is already the start read.
  arm();
  if (!running) read();

  return () => {
    stopped = true;
    disarmTimer();
    unsubscribe();
  };
}
