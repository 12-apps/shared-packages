import type { AdapterTokenCache, CachedToken } from "../core/token-cache-port";

/**
 * A token cache whose every answer comes a turn of the event loop later, as a
 * store in another process does: a read or a write that is not awaited shows.
 */
export function slowTokenCache() {
  const held = new Map<string, CachedToken>();
  const later = () => new Promise<void>((resolve) => setImmediate(resolve));
  const tokens: AdapterTokenCache = {
    get: async (key) => (await later(), held.get(key)),
    set: async (key, token) => (await later(), held.set(key, token)),
    delete: async (key) => (await later(), held.delete(key)),
  };
  return { tokens, held };
}
