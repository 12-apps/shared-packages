/**
 * THE CONTRACT BOTH `TimingDiagram` RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 */
import type { TimingDiagramCopy } from '../../../copy/data-display';

export type TimingDiagramVariant = 'waterfall' | 'stacked' | 'horizontal';

export interface TimingData {
  dns?: number;
  connect?: number;
  ssl?: number;
  request?: number;
  response?: number;
  total: number;
}

export interface TimingDiagramBaseProps {
  /** The region's accessible name and its visible heading. REQUIRED. */
  copy: TimingDiagramCopy;
  data: TimingData;
  showLabels?: boolean;
  color?: string;
  height?: number;
  animated?: boolean;
  showTooltips?: boolean;
  variant?: TimingDiagramVariant;
}
