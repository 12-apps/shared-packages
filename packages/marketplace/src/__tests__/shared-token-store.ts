import type { MarketplaceTokenStore } from "../core/token-store";

/** One store as every process of a host reads it: text by key, with what was asked of it, and switches to take it down, or to fill it (it reads and removes, and takes nothing new). */
export function sharedTokenStore() {
  const texts = new Map<string, string>();
  const claims = new Set<string>();
  const lifetimes = new Map<string, number>();
  const state = { down: false, full: false };
  const answering = () => {
    if (state.down) throw new Error("connection refused");
  };
  const taking = () => {
    answering();
    if (state.full) throw new Error("out of memory");
  };
  const store: MarketplaceTokenStore = {
    read: async (key) => {
      answering();
      return texts.get(key) ?? null;
    },
    write: async (key, text, ttlMs) => {
      taking();
      texts.set(key, text);
      lifetimes.set(key, ttlMs);
    },
    remove: async (key) => {
      answering();
      texts.delete(key);
      claims.delete(key);
    },
    claim: async (key) => {
      taking();
      if (claims.has(key)) return false;
      claims.add(key);
      return true;
    },
  };
  return { store, texts, claims, lifetimes, state };
}
