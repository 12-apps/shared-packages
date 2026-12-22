import type { HeatMapBaseProps } from './HeatMap.base';

export type {
  HeatMapAxisItem,
  HeatMapBaseProps,
  HeatMapCell,
  HeatMapLabels,
  HeatMapScale,
  HeatMapTone,
} from './HeatMap.base';

export interface HeatMapProps extends HeatMapBaseProps {
  className?: string;
}
