import type { StyleProp, ViewStyle } from 'react-native';

import type { ChartProps as WebChartProps } from './Chart.types';

export type { ChartDataPoint, ChartSeries } from './Chart.types';

/** The types the native chart draws: the web's. */
export type ChartType = NonNullable<WebChartProps['type']>;

/** Props of the web chart that a device has no use for, or that the web chart never reads. */
type WebOnly = 'className' | 'style' | 'width' | 'onFocus' | 'onBlur' | 'showGrid' | 'percentage';

export interface ChartProps extends Omit<WebChartProps, WebOnly> {
  /** Read only with `responsive={false}`, as on the web. */
  width?: number | `${number}%`;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  dataTestId?: string;
}
