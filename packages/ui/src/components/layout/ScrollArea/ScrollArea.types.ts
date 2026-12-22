import type { BoxProps } from '@mui/material/Box/index.js';
import type { RefObject } from 'react';

import type { ScrollAreaScrollToTop, ScrollAreaSharedProps } from './ScrollArea.base';

export type { ScrollAreaVariant, ScrollOrientation } from './ScrollArea.base';

export type ScrollbarSize = 'thin' | 'medium' | 'thick';

export type ScrollAreaProps = ScrollAreaBase & ScrollAreaScrollToTop;

export interface ScrollAreaBase extends Omit<BoxProps, 'ref' | keyof ScrollAreaSharedProps>, ScrollAreaSharedProps {
  /** External ref to attach to the scrollable element - useful for composing with VirtualList */
  scrollRef?: RefObject<HTMLDivElement | null>;

  /** Width of the scroll area container */
  width?: number | string;

  /** Height of the scroll area container */
  height?: number | string;

  /** Maximum height before scrolling is enabled */
  maxHeight?: number | string;

  /** Maximum width before scrolling is enabled */
  maxWidth?: number | string;

  /** Size of the scrollbar */
  scrollbarSize?: ScrollbarSize;

  /** Whether scrollbars auto-hide when not in use */
  autoHide?: boolean;

  /** Auto-hide delay in milliseconds */
  autoHideDelay?: number;

  /** Scroll event handler */
  onScroll?: (event: React.UIEvent<HTMLDivElement>) => void;

  /** Custom scrollbar color */
  scrollbarColor?: string;

  /** Custom scrollbar track color */
  scrollbarTrackColor?: string;

  /** Padding for scroll content */
  contentPadding?: number | string;
}
