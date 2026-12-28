import { useEffect, useRef, useState } from 'react';

import type { InfiniteScrollProps } from './InfiniteScroll.types';

type ScrollableTarget = InfiniteScrollProps['scrollableTarget'];

/** A string target is looked up by id first, then as a selector. */
const resolveScrollable = (scrollableTarget: ScrollableTarget): Element | null => {
  if (!scrollableTarget) return null;

  if (typeof scrollableTarget === 'string') {
    return (
      document.getElementById(scrollableTarget) || document.querySelector(scrollableTarget)
    );
  }

  return scrollableTarget;
};

interface ObserverArgs {
  testMode: boolean;
  /** The observer's `rootMargin` — px, which is all `IntersectionObserver` takes. */
  rootMargin: string;
  scrollableTarget: ScrollableTarget;
}

/**
 * Watches a zero-size sentinel at the end of the list. `rootMargin` is what makes
 * it fire before the sentinel is actually on screen, so the next page is already
 * loading by the time the user reaches the bottom.
 */
export const useSentinel = ({ testMode, rootMargin, scrollableTarget }: ObserverArgs) => {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [isIntersecting, setIsIntersecting] = useState(false);

  useEffect(() => {
    if (testMode || !sentinelRef.current) return;

    const observer = new window.IntersectionObserver(
      ([entry]) => {
        if (entry) {
          setIsIntersecting(entry.isIntersecting);
        }
      },
      {
        root: resolveScrollable(scrollableTarget) || undefined,
        rootMargin,
        threshold: 0,
      },
    );

    observer.observe(sentinelRef.current);

    return () => observer.disconnect();
  }, [testMode, rootMargin, scrollableTarget]);

  return { sentinelRef, isIntersecting };
};
