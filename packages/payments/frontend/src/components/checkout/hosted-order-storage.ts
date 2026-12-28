/**
 * The part of the Web Storage API a parked order needs, spelled out so a native
 * host needs no DOM types. In a file with no `.native` twin (FUT-7155): a host
 * whose TypeScript follows Metro's suffixes finds it on every platform.
 */
export interface HostedOrderStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
