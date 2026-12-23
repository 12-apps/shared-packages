import type { HostedOrderStorage } from "./hosted-order-storage";

/**
 * `./hosted-page.ts` on a phone (FUT-7155): the same names, with no tab and no
 * address bar behind them.
 */

const kept = new Map<string, string>();

/**
 * Where a parked order is kept: in memory, for the life of the app process.
 *
 * That is what a tab's `sessionStorage` is, and it is on purpose not a durable
 * store: a pending order that outlived the process would resurface in a later,
 * unrelated session. An app the system ends while the buyer is at the provider
 * comes back with nothing parked; the webhook still settles the order.
 */
export const hostedOrderStorage: HostedOrderStorage = {
  getItem: (key) => kept.get(key) ?? null,
  setItem: (key, value) => {
    kept.set(key, value);
  },
  removeItem: (key) => {
    kept.delete(key);
  },
};

export function visitStorage(): HostedOrderStorage {
  return hostedOrderStorage;
}

let landed: ReadonlySet<string> = new Set();

/** A query name as written in a link; one that does not decode stays as it is. */
function decoded(name: string): string {
  try {
    return decodeURIComponent(name.replace(/\+/g, " "));
  } catch {
    return name;
  }
}

/**
 * The names in `url`'s query, read off the string: a deep link's scheme is the
 * app's own, and React Native's `URL` is not the browser's.
 */
function queryNames(url: string): string[] {
  const [beforeHash = ""] = url.split("#");
  const start = beforeHash.indexOf("?");
  if (start === -1) return [];
  const pairs = beforeHash.slice(start + 1).split("&");
  return pairs.filter(Boolean).map((pair) => decoded(pair.split("=")[0] ?? ""));
}

/**
 * Tells the package which link opened the checkout, the phone's
 * `window.location`: the whole URL, as `Linking.getInitialURL()` and the `url`
 * event give it. Until a host calls this, nothing says a buyer came back from a
 * provider's page.
 *
 * It holds until it is called again, as an address bar does: pass `null` when
 * the buyer leaves the checkout, or a later visit still reads as a return.
 */
export function setHostedReturnUrl(url: string | null): void {
  landed = new Set(url === null ? [] : queryNames(url));
}

/** Whether the link that opened the checkout has `name` in its query. */
export function openedWith(name: string): boolean {
  return landed.has(name);
}
