import { scrolledSinceTap } from '../../../platform/scroll-since-tap.native';

/** Answers whether the reader has scrolled since their last tap or key press; `false` before the first. Stable. */
export function useScrolledSinceTap(): () => boolean {
  return scrolledSinceTap;
}
