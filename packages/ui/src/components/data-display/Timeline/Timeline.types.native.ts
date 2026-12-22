import type { TimelineBaseProps } from './Timeline.base';

export type { TimelineItem } from './Timeline.base';

/** The native `Timeline`: the shared contract. */
export interface TimelineProps extends TimelineBaseProps {
  testID?: string;
  'data-testid'?: string;
}
