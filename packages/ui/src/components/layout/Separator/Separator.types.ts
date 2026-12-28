import type { SeparatorBaseProps } from './Separator.base';

export type { SeparatorOrientation, SeparatorSize } from './Separator.base';

export type SeparatorVariant = 'solid' | 'dashed' | 'dotted' | 'gradient';

export interface SeparatorProps extends SeparatorBaseProps {
  variant?: SeparatorVariant;
  className?: string;
}
