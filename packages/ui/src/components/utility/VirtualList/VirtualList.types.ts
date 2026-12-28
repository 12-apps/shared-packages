import type { CSSProperties, RefObject } from 'react';

import type { VirtualGridBaseProps, VirtualListBaseProps } from './VirtualList.base';

export type { VirtualListItem, VirtualListVariant } from './VirtualList.base';

export interface VirtualListProps extends VirtualListBaseProps<CSSProperties> {
  className?: string;
  style?: CSSProperties;
  /** External scroll container ref - when provided, uses this element for scroll events */
  scrollContainerRef?: RefObject<HTMLElement | null>;
  /** Disable internal scroll container - use when composing with external ScrollArea */
  disableInternalScroll?: boolean;
}

export interface VirtualGridProps extends VirtualGridBaseProps<CSSProperties> {
  className?: string;
  style?: CSSProperties;
  /** External scroll container ref - when provided, uses this element for scroll events */
  scrollContainerRef?: RefObject<HTMLElement | null>;
  /** Disable internal scroll container - use when composing with external ScrollArea */
  disableInternalScroll?: boolean;
}
