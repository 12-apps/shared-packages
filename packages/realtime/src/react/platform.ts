/**
 * What the client asks of a BROWSER: the page's own origin and its `pagehide`
 * event. Every read of `window` and `location` in this package's client lives
 * here; Metro resolves `./platform` to `platform.native.ts`, which reads
 * neither, so a native bundle never carries one (FUT-7230).
 */

/**
 * Where the gateway listens, derived from this context's own origin.
 *
 * `location`, not `window.location`: this module also runs inside a SharedWorker,
 * which has no `window` at all. Reading it through `window` failed the capability
 * check in `createWebSocketSource` rather than throwing, so the worker would have
 * quietly served every tab over SSE — a WebSocket switched off by accident. A
 * worker's `location` is its own script URL, same origin as the page that spawned it.
 */
export function defaultSocketUrl(): string {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${location.host}/ws`;
}

/** Whether there is an origin to derive {@link defaultSocketUrl} from (false under SSR and node). */
export function hasOrigin(): boolean {
  return typeof location !== "undefined";
}

/** Call `listener` when the page is being left; returns the unsubscribe. */
export function onPageHide(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("pagehide", listener);
  return () => window.removeEventListener("pagehide", listener);
}
