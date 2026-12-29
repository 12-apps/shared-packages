/**
 * Running a refresh to its end (12-61).
 *
 * Split out of `pull-to-refresh.tsx`, which decides WHETHER a pull is ours;
 * this is what happens once one is let go.
 */

/**
 * The longest a refresh may hold the spinner before the gesture takes itself
 * back. Only a host callback that never settles ever reaches it.
 */
const STUCK_REFRESH_MS = 15_000;

/** What {@link startRefresh} reads from the mount, at the moment it needs it. */
export interface RefreshDeps {
  current: {
    refresh: (() => void | Promise<unknown>) | undefined;
    onDiagnostic?: Diagnostic;
  };
}

type Diagnostic = (message: string, context?: Record<string, unknown>) => void;

/** A fault, with its `reason`: what a host's sink tells one from the mount report by. */
export function reportFailure(onDiagnostic: Diagnostic | undefined, message: string, error: unknown): void {
  onDiagnostic?.(message, { reason: error instanceof Error ? error.message : String(error) });
}

/** Show the spinner, run the refresh, and always give the chip back. */
export function startRefresh(latest: RefreshDeps, setRefreshing: (on: boolean) => void): void {
  const { refresh } = latest.current;
  if (!refresh) return;
  setRefreshing(true);
  // The async wrapper is load-bearing: `Promise.resolve(refresh())` evaluates
  // `refresh()` FIRST, so a host whose callback throws synchronously escapes
  // before `.finally` is attached — and the "refreshing" latch then refuses
  // every later gesture for the life of the mount. Inside an async function the
  // same throw becomes a rejection this chain can see.
  const running = (async () => refresh())();
  // A promise that never settles would latch just as permanently, so the
  // spinner has an outside edge. Generous on purpose: the web's default is
  // replacing the document and will never reach it.
  const bail = setTimeout(() => setRefreshing(false), STUCK_REFRESH_MS);
  running
    .catch((error: unknown) => {
      reportFailure(latest.current.onDiagnostic, "pwa: pull-to-refresh failed", error);
    })
    // On the web's default the document is already being replaced and this never
    // runs, which is exactly right: the spinner must not blink off a frame
    // before the new page paints.
    .finally(() => {
      clearTimeout(bail);
      setRefreshing(false);
    });
}
