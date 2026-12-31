import type { AdapterTokenCache } from "../core/token-cache-port";

/** The keys a case's in-memory token cache holds. */
export function tokenKeys(tokens: AdapterTokenCache): string[] {
  if (!(tokens instanceof Map)) throw new Error("this case's token cache is not a Map");
  return [...(tokens as Map<string, unknown>).keys()];
}
