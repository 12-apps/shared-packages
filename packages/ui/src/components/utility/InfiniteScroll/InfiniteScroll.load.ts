import { useCallback, useEffect, useRef } from 'react';

import type { InfiniteScrollBaseProps } from './InfiniteScroll.base';

/**
 * THE LOAD-MORE RULES, ONCE, FOR BOTH RENDERERS.
 *
 * Imports no MUI, no DOM and no react-native. The web feeds it the
 * sentinel's `IntersectionObserver` answer, native its scroll view's distance
 * to the end; what happens next — no second call while one is in flight, none
 * once `hasMore` is false, none while `error` is set, and the next one as soon
 * as the host clears it — is decided here.
 */
type LoadArgs = Pick<
  InfiniteScrollBaseProps,
  'hasMore' | 'loading' | 'error' | 'loadMore' | 'onError' | 'testTriggerRef'
> & {
  /** The end is within reach: the web's sentinel intersects, native's scroll is within `threshold`. */
  isIntersecting: boolean;
  testMode: boolean;
};

/**
 * A ref rather than state guards re-entry, so a second intersection landing while
 * the first `loadMore` is still in flight is dropped rather than queued.
 */
export const useLoadMore = ({
  hasMore,
  loading,
  error,
  loadMore,
  onError,
  isIntersecting,
  testMode,
  testTriggerRef,
}: LoadArgs) => {
  const loadingRef = useRef(false);

  const handleLoadMore = useCallback(async () => {
    if (loadingRef.current || !hasMore || error) {
      return;
    }

    loadingRef.current = true;

    try {
      await loadMore();
    } catch (err) {
      const errorObj = err instanceof Error ? err : new Error('Unknown error');
      onError?.(errorObj);
    } finally {
      loadingRef.current = false;
    }
  }, [hasMore, error, loadMore, onError]);

  // Expose test trigger for test mode
  useEffect(() => {
    if (testMode && testTriggerRef) {
      testTriggerRef.current = handleLoadMore;
    }

    return () => {
      if (testMode && testTriggerRef) {
        testTriggerRef.current = undefined;
      }
    };
  }, [testMode, testTriggerRef, handleLoadMore]);

  useEffect(() => {
    if (isIntersecting && hasMore && !loading && !error) {
      handleLoadMore();
    }
  }, [isIntersecting, hasMore, loading, error, handleLoadMore]);

  // Native asks from its scroll reports rather than through `isIntersecting`,
  // and needs to know whether an ask would start a page before it spends one.
  const ready = useCallback(() => !loadingRef.current && hasMore && !error, [hasMore, error]);

  return { handleLoadMore, ready };
};
