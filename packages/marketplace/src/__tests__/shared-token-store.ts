import type { MarketplaceTokenStore } from "../core/token-store";

/** One store as every process of a host reads it: text by key, with what was asked of it, and a switch to take it down. */
export function sharedTokenStore() {
  const texts = new Map<string, string>();
  const claims = new Set<string>();
  const lifetimes = new Map<string, number>();
  const state = { down: false };
  const answering = () => {
    if (state.down) throw new Error("connection refused");
  };
  const store: MarketplaceTokenStore = {
    read: async (key) => {
      answering();
      return texts.get(key) ?? null;
    },
    write: async (key, text, ttlMs) => {
      answering();
      texts.set(key, text);
      lifetimes.set(key, ttlMs);
    },
    remove: async (key) => {
      answering();
      texts.delete(key);
      claims.delete(key);
    },
    claim: async (key) => {
      answering();
      if (claims.has(key)) return false;
      claims.add(key);
      return true;
    },
  };
  return { store, texts, claims, lifetimes, state };
}
