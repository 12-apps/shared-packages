import type { ReactNode } from 'react';

export type ScrollOrientation = 'vertical' | 'horizontal' | 'both';
export type ScrollAreaVariant = 'default' | 'overlay' | 'glass';

/**
 * Conditionally-required copy for the scroll-to-top control. The fab only exists
 * when `scrollToTopButton` is set, so only that side of the union owes a name —
 * a host that never shows the button is not asked for a word it cannot place.
 */
export type ScrollAreaScrollToTop =
  | { scrollToTopButton?: false; scrollToTopLabel?: never }
  | { scrollToTopButton: true; scrollToTopLabel: string };

/** What both renderers take. */
export interface ScrollAreaSharedProps {
  /**
   * The scroll region's accessible name. REQUIRED: the viewport is a
   * `role="region"`, so a screen reader announces this word and no other. The
   * package cannot know whether it wraps a menu, a chat log or a table.
   */
  regionLabel: string;

  /** Content to be rendered inside the scrollable area */
  children: ReactNode;

  /** Scroll orientation */
  orientation?: ScrollOrientation;

  /** Enable smooth scrolling behavior */
  smoothScroll?: boolean;

  /** Visual variant of the scroll area */
  variant?: ScrollAreaVariant;

  /**
   * How far down the scroll-to-top button appears (default 100) — design px,
   * scaled with the theme's type scale.
   */
  scrollToTopThreshold?: number;

  /** Always show scrollbars */
  alwaysShowScrollbar?: boolean;

  /** Disable scrolling */
  disabled?: boolean;

  /** Loading state */
  loading?: boolean;

  /** Empty state content */
  emptyContent?: ReactNode;

  /** Test ID for testing */
  testId?: string;

  /** Callback when scroll area is resized - useful for responsive virtualization */
  onResize?: (dimensions: { width: number; height: number }) => void;
}
