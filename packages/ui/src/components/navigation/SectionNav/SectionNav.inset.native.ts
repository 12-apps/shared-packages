import { initialWindowMetrics } from 'react-native-safe-area-context';

import { sectionNavBarMetrics } from './SectionNav.metrics';
import type { SectionNavBarOptions } from './SectionNav.types.native';

/**
 * The bar's full height on screen in design px, the safe area included: what a
 * host reserves at the foot of its content so nothing it floats (a toast, a
 * receipt) lands under the bar. A number, where the web's is a CSS length.
 *
 * `theme` is the web signature's and is not read: design px need no root size.
 */
export function sectionNavBarInset(_theme?: unknown, options: SectionNavBarOptions = {}): number {
  const bottom = options.bottomInset ?? initialWindowMetrics?.insets.bottom ?? 0;
  return sectionNavBarMetrics(options.compact === true).barHeight + bottom;
}
