import type { MutableRefObject, ReactNode } from 'react';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR — and nothing else.
 *
 * Imports no MUI and no react-native: it ships in both declaration outputs.
 * The web adds `className`, a CSS `style` and `scrollableTarget` in
 * `InfiniteScroll.types.ts`; the native side adds a view `style` in
 * `InfiniteScroll.types.native.ts`.
 */
export type InfiniteScrollVariant = 'default' | 'reverse' | 'horizontal';

export interface InfiniteScrollBaseProps {
  /**
   * The two states the scroller renders on its own: fetching the next page,
   * and having reached the end. REQUIRED — both were English literals.
   */
  loadingText: string;
  endText: string;
  children: ReactNode;
  variant?: InfiniteScrollVariant;
  hasMore: boolean;
  loading: boolean;
  /**
   * How far before the end the next page is requested (default 150) — design
   * px, scaled with the theme's type scale.
   */
  threshold?: number;
  loadMore: () => void | Promise<void>;
  loader?: ReactNode;
  endMessage?: ReactNode;
  error?: Error | null;
  /**
   * The error line when `error` carries no message of its own. Defaults to the
   * English it always read; a pt-BR host passes
   * `UI_LABELS['pt-BR'].infiniteScroll.loadFailed`.
   */
  errorText?: string;
  errorComponent?: ReactNode;
  onError?: (error: Error) => void;
  /**
   * The `horizontal` variant's width. A number of 1 or less is a fraction of
   * the parent (as in `sx`); a larger number is design px, scaled with the
   * theme's type scale; a string is used as given.
   */
  width?: number | string;
  /**
   * Test mode: Bypasses IntersectionObserver and provides direct trigger.
   * Use only in test environments.
   * @internal
   */
  testMode?: boolean;
  /**
   * Test trigger: Function to manually trigger load more in test mode.
   * @internal
   */
  testTriggerRef?: MutableRefObject<(() => void) | undefined>;
}

export interface InfiniteScrollState {
  loading: boolean;
  hasMore: boolean;
  error: Error | null;
}
