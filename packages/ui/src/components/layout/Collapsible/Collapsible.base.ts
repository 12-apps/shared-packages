import type { ReactNode } from 'react';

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
