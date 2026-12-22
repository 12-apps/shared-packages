import type { StyleProp, ViewStyle } from 'react-native';

import type { ChartProps as WebChartProps } from './Chart.types';
import type { CartesianKind } from './chart-cartesian';

export type { ChartDataPoint, ChartSeries } from './Chart.types';

/** The types the native chart draws. A pie, a radar and a scatter are not among them, so asking for one does not compile. */
export type ChartType = CartesianKind;

/** Props of the web chart that a device has no use for, or that only an undrawn type reads. */
type WebOnly =
  | 'type'
  | 'className'
  | 'style'
  | 'width'
  | 'onFocus'
  | 'onBlur'
  | 'showTooltip'
  | 'showGrid'
  | 'percentage'
  | 'showValues'
  | 'innerRadius'
  | 'centerLabel';

export interface ChartProps extends Omit<WebChartProps, WebOnly> {
  type?: ChartType;
  /** Read only with `responsive={false}`, as on the web. */
  width?: number | `${number}%`;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  dataTestId?: string;
}
