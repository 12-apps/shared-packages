import type { ReactNode } from 'react';

import type { IconGlyphBaseProps } from '../../../icons/Icon.types';
import type { SizeValue } from '../../../tokens/vocabulary';

/** What both renderers take. */
export interface CollapsibleBaseProps {
  children: ReactNode;
  open: boolean;
  duration?: number;
  onToggle?: (open: boolean) => void;
  disabled?: boolean;
  keepMounted?: boolean;
  /** Maximum height constraint - useful when child has scrollable content */
  maxHeight?: number;
  /** `id` of the region element, so a toggle outside it can point `aria-controls` at it. */
  id?: string;
}

export interface CollapsibleContentBaseProps {
  children: ReactNode;
}

/** What `CollapsibleChevron` takes, on both renderers. */
export interface CollapsibleChevronProps extends Pick<IconGlyphBaseProps, 'color' | 'ink' | 'dataTestId' | 'testID'> {
  /** Whether what it stands beside is open: the chevron points up then, down otherwise. */
  open: boolean;
  /** The glyph's step; `sm` when left out. */
  size?: SizeValue;
}
