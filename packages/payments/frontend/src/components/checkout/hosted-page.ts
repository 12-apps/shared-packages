/**
 * THE TWO THINGS A PARKED CHECKOUT ASKS OF THE PAGE IT RUNS IN: a store that
 * lives as long as the visit, and the query in its address (FUT-7155).
 *
 * Reads only, and no decision: which entry may be resumed is `./hosted-store`
 * and `./hosted-return`, one copy for every platform. A phone has neither a tab
 * nor an address bar, so Metro takes `./hosted-page.native.ts` instead of this
 * file; the two export the same readers.
 */

/** The part of the Web Storage API a parked order needs, spelled out so a native host needs no DOM types. */
export interface HostedOrderStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * This tab's store. THROWS where there is no window or the browser refuses
 * storage, so every caller reads it inside its own `try`.
 */
export function visitStorage(): HostedOrderStorage | undefined {
  return window.sessionStorage;
}

/** Whether the page's address has `name` in its query. `false` where there is no page. */
export function openedWith(name: string): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).has(name);
}
