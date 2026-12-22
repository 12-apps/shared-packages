import type { HeatMapBaseProps } from './HeatMap.base';

export type {
  HeatMapAxisItem,
  HeatMapBaseProps,
  HeatMapCell,
  HeatMapLabels,
  HeatMapScale,
  HeatMapTone,
} from './HeatMap.base';

/** The native `HeatMap`: the shared contract. `className` is the web's alone. */
export interface HeatMapProps extends HeatMapBaseProps {
  testID?: string;
  'data-testid'?: string;
}
