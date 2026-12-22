import { useMediaMatch } from './use-breakpoint';

/**
 * `true` while the primary pointer is coarse (a finger), for a tap floor a
 * width cannot decide: a touch screen as wide as a desktop. It follows the
 * `(pointer: coarse)` media query, a change included, and is `false` on a
 * server render and where `matchMedia` is missing.
 */
export function useCoarsePointer(): boolean {
  return useMediaMatch('(pointer: coarse)');
}
