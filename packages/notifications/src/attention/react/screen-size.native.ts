/** How big the screen is on a PHONE: the app's window. `screen-size.ts` is the browser's. */
import { Dimensions } from 'react-native';

import type { ScreenSize } from './dock-geometry';

/** Read on every call, so a turned phone or a split screen is met as it is then. */
export function screenSize(): ScreenSize {
  const { width, height } = Dimensions.get('window');
  return { width, height };
}
