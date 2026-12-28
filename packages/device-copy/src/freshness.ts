/**
 * Whether a read is newer than the copy the device holds, by the server's
 * `generatedAt`.
 *
 * Only a newer document is a sync. A cache that answers while the network is
 * down, or a retry that re-serves the same answer, proves nothing about being
 * in touch — and re-marking the clock from an old `generatedAt` would set it
 * back. A stamp that cannot be read, on either side (an older API, a copy
 * saved before stamps), cannot say, so it counts as new.
 *
 * `held` is `null` when the device holds no copy at all, which is new too.
 */
export function isNewer(next: string | undefined, held: string | undefined | null): boolean {
  const a = Date.parse(next ?? "");
  const b = Date.parse(held ?? "");
  if (Number.isNaN(a) || Number.isNaN(b)) return true;
  return a > b;
}
