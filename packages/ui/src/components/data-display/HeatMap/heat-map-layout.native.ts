/**
 * The native heat-map layout: the shared decision, fed the device's font scale
 * and the shared width estimate (a device has no canvas to measure with).
 */
import { useWindowDimensions } from 'react-native';

import { heatMapLayout, type HeatMapData, type HeatMapLayout } from './heat-map-layout.base';
import { estimateText } from './heat-map-measure.base';
import { useBreakpointDown } from '../../../provider/use-breakpoint.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

export interface NativeHeatMapLayout extends HeatMapLayout {
  /**
   * A design px as this device draws it. React Native scales a `Text`'s size by
   * the reader's font scale and nothing else, so the boxes around the figures
   * are scaled here, as the web's `rem` boxes are.
   */
  scale: (px: number) => number;
}

/**
 * How the grid is drawn at the view's width. Before its first layout (`null`)
 * the window's width stands in: a step that does not fit the window cannot fit
 * the view, so the first frame is already close to the settled one.
 */
export function useHeatMapLayout(measured: number | null, data: HeatMapData): NativeHeatMapLayout {
  const window = useWindowDimensions();
  const narrow = useBreakpointDown('md');
  const { bold, medium } = useUiTheme().typography.weights;
  const scale = (px: number): number => px * window.fontScale;
  const layout = heatMapLayout(
    data,
    { available: measured ?? window.width, narrow },
    { scale, measure: estimateText, boldWeight: bold, mediumWeight: medium },
  );
  return { ...layout, scale };
}
