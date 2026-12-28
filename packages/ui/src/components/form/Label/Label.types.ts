import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';

import type { LabelBaseProps } from './Label.base';

/** The web `Label`: the shared contract, plus everything a `<label>` accepts. */
export interface LabelProps
  extends LabelBaseProps,
    Omit<HTMLAttributes<globalThis.HTMLLabelElement>, keyof LabelBaseProps> {
  glass?: boolean;
  gradient?: boolean;
  ripple?: boolean;
  className?: string;
  style?: CSSProperties;
  tooltip?: string | ReactNode;
  onClick?: (event: React.MouseEvent<globalThis.HTMLLabelElement>) => void;
  onFocus?: (event: React.FocusEvent<globalThis.HTMLLabelElement>) => void;
  onBlur?: (event: React.FocusEvent<globalThis.HTMLLabelElement>) => void;
}
