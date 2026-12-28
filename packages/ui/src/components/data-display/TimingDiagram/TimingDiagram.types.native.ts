import type { TimingDiagramBaseProps } from './TimingDiagram.base';

export type { TimingData, TimingDiagramBaseProps, TimingDiagramVariant } from './TimingDiagram.base';

/** The native `TimingDiagram`: the shared contract. */
export interface TimingDiagramProps extends TimingDiagramBaseProps {
  testID?: string;
  'data-testid'?: string;
}
