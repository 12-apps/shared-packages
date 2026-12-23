import type React from 'react';

import type { AnimatedIconBaseProps } from './AnimatedIcon.base';

export type { AnimationSize, AnimationVariant } from './AnimatedIcon.base';

export interface AnimatedIconProps extends AnimatedIconBaseProps {
  /** Additional CSS class name */
  className?: string;

  /** Inline styles */
  style?: React.CSSProperties;

  /** Click handler */
  onClick?: (event: React.MouseEvent) => void;

  /** Focus event handler */
  onFocus?: (event: React.FocusEvent) => void;

  /** Blur event handler */
  onBlur?: (event: React.FocusEvent) => void;
}
