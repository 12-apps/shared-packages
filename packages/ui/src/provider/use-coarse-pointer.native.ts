/**
 * The native reading of the pointer: a device app is driven by a finger, and
 * React Native has no media query to ask, so the answer is always `true`.
 */
export function useCoarsePointer(): boolean {
  return true;
}
