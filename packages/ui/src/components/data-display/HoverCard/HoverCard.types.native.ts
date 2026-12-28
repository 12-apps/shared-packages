import type * as React from 'react';

import type { HoverCardBaseProps } from './HoverCard.base';

export type { HoverCardAnimation, HoverCardPlacement, HoverCardVariant } from './HoverCard.base';

export interface HoverCardProps extends HoverCardBaseProps {
  /** The card's content, and the trigger too when there is no `trigger`. */
  children?: React.ReactNode;
  /** What a screen reader calls the open card. Its title when left out, else its description. */
  'aria-label'?: string;
  testID?: string;
  'data-testid'?: string;
}
