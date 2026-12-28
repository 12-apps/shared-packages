/**
 * `./platform.ts` on a phone: there is no page, so there is no origin to derive
 * an endpoint from and no `pagehide` to hear.
 *
 * With no `transport.socketUrl` the client therefore opens no socket and reports
 * it through its status; it never guesses an endpoint and never throws.
 */

/** No origin, so no derived endpoint. Unreachable from the client: {@link hasOrigin} guards it. */
export function defaultSocketUrl(): string {
  return "";
}

/** A native app always has to name its gateway. */
export function hasOrigin(): boolean {
  return false;
}

/** Nothing to hear: only a SharedWorker port needs a goodbye, and there is no SharedWorker. */
export function onPageHide(): () => void {
  return () => {};
}
