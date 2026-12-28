/** A whole, non-negative, safe integer. */
export function isWhole(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}
