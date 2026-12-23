import type { ReactNode } from 'react';

import type { SizeValue } from '../../../tokens/vocabulary';

export type SeparatorOrientation = 'horizontal' | 'vertical';
export type SeparatorSize = SizeValue;

/** What the web and the native `Separator` share; each adds its own `variant`. */
export interface SeparatorBaseProps {
  orientation?: SeparatorOrientation;
  size?: SeparatorSize;
  /** A CSS colour, or a palette path such as `primary.main`. */
  color?: string;
  /** On the axis the rule separates along only; a number is design px, a string carries its units. */
  margin?: number | string;
  /** Unset is the full run; 1 or less is a fraction of the parent; else design px, or a string with units. */
  length?: number | string;
  /** A label, drawn between two rules. */
  children?: ReactNode;
  'data-testid'?: string;
}
