import type * as React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import type { RegionMapLayer, RegionMapProps as RegionMapWebProps } from './RegionMap.types';

/** The native `RegionMap`: the web's contract, with `style` where the web has `className`. */
export interface RegionMapProps extends Omit<RegionMapWebProps, 'className' | 'overlay'> {
  /**
   * A host layer drawn INSIDE the drawing, over the excluded hatch and under
   * the circles, highlights and centre, in projected metres. Return
   * `react-native-svg` ELEMENTS (`Path`, `Circle`, `G`…): a DOM `<path>` does
   * not draw on a device. No touch lands on it: taps go through to the areas.
   */
  overlay?: (layer: RegionMapLayer) => React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  'data-testid'?: string;
}
