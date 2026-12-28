import type * as React from 'react';

import type { InteractiveTooltipBaseProps } from './InteractiveTooltip.base';

export type { InteractiveTooltipVariant } from './InteractiveTooltip.base';

export interface InteractiveTooltipProps extends InteractiveTooltipBaseProps {
  /** The one element that is pressed. */
  children: React.ReactElement;
  /** What a screen reader calls the open bubble. Its content when left out, where that is plain text. */
  'aria-label'?: string;
  testID?: string;
  'data-testid'?: string;
}
