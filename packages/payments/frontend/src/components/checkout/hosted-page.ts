/**
 * THE TWO THINGS A PARKED CHECKOUT ASKS OF THE PAGE IT RUNS IN: a store that
 * lives as long as the visit, and the query in its address (FUT-7155).
 *
 * Reads only, and no decision: which entry may be resumed is `./hosted-store`
 * and `./hosted-return`, one copy for every platform. A phone has neither a tab
 * nor an address bar, so Metro takes `./hosted-page.native.ts` instead of this
 * file; the two export the same names.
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

/**
 * The same store under the name the `react-native` entry gives a host. A
 * react-native-web bundle that forces that condition runs in a page and loads
 * this file, so what its host reads must be what the rule reads.
 */
export const hostedOrderStorage: HostedOrderStorage = {
  getItem: (key) => visitStorage()?.getItem(key) ?? null,
  setItem: (key, value) => visitStorage()?.setItem(key, value),
  removeItem: (key) => visitStorage()?.removeItem(key),
};

/** The link a host handed in; `undefined` until one does, and the page's own address is read. */
let handed: string | null | undefined;

/** The `react-native` entry's setter, in a page: the link stands in for the address, `null` for no link. */
export function setHostedReturnUrl(url: string | null): void {
  handed = url;
}

/** Whether the address (or the link handed in instead) has `name` in its query. `false` where there is neither. */
export function openedWith(name: string): boolean {
  if (handed !== undefined) return new URLSearchParams(handed?.split("#")[0]?.split("?").slice(1).join("?")).has(name);
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).has(name);
}
