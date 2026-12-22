import type { ShareBarBaseProps } from './ShareBar.base';

export type { ShareBarBaseProps, ShareBarSegment } from './ShareBar.base';

/** The native `ShareBar`: the shared contract. `className` is the web's alone. */
export interface ShareBarProps extends ShareBarBaseProps {
  testID?: string;
  'data-testid'?: string;
}
