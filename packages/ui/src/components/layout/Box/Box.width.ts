import * as React from 'react';

/**
 * The web side of `Box`'s `onWidthChange`: a `ResizeObserver` on the box while
 * a callback is given, and none otherwise, so a box that does not ask costs
 * nothing. It reports the border box (`getBoundingClientRect`), padding
 * included, the number native's `onLayout` gives; `utility/Overflow`'s
 * `useMeasuredWidth` reads the content box, so it is not reused here. An
 * unchanged width is not reported again, and the observer goes with the box.
 * With no `ResizeObserver` (a server pass, jsdom) nothing is reported.
 */
export function useWidthChange(target: React.RefObject<HTMLElement | null>, onWidthChange: ((width: number) => void) | undefined): void {
  const latest = React.useRef(onWidthChange);
  React.useEffect(() => {
    latest.current = onWidthChange;
  });
  const observing = onWidthChange !== undefined;
  React.useEffect(() => {
    const element = target.current;
    if (!observing || element === null || typeof ResizeObserver === 'undefined') return undefined;
    let last: number | undefined;
    const observer = new ResizeObserver(() => {
      const width = element.getBoundingClientRect().width;
      if (width === last) return;
      last = width;
      latest.current?.(width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [observing, target]);
}

/** One node handed to the caller's ref and to the box's own. */
export function useSharedRef<T>(own: React.MutableRefObject<T | null>, theirs: React.ForwardedRef<T>): React.RefCallback<T> {
  return React.useCallback(
    (node: T | null) => {
      own.current = node;
      if (typeof theirs === 'function') theirs(node);
      else if (theirs !== null) theirs.current = node;
    },
    [own, theirs],
  );
}
