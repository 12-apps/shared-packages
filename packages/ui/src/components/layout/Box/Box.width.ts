import * as React from 'react';

/** The laid-out border-box width an observation carries; `offsetWidth` where `borderBoxSize` is missing. */
function borderBoxWidth(entry: ResizeObserverEntry | undefined, element: HTMLElement): number {
  return entry?.borderBoxSize?.[0]?.inlineSize ?? element.offsetWidth;
}

/**
 * The web side of `Box`'s `onWidthChange`: a `ResizeObserver` on the box while
 * a callback is given, and none otherwise, so a box that does not ask costs
 * nothing. It observes and reports the border box, padding included, as laid
 * out: an ancestor's CSS transform (a `scale` entry transition) does not shrink
 * it, the number native's `onLayout` gives. `utility/Overflow`'s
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
    const observer = new ResizeObserver((entries) => {
      const width = borderBoxWidth(entries.at(-1), element);
      if (width === last) return;
      last = width;
      latest.current?.(width);
    });
    observer.observe(element, { box: 'border-box' });
    return () => observer.disconnect();
  }, [observing, target]);
}

/**
 * One node handed to the caller's ref and to the box's own. It returns a
 * cleanup, so React 19 detaches through it: a caller's callback ref that
 * returned a cleanup gets that cleanup run, and one that did not is called
 * with `null`, exactly as when the ref reached the element directly. React 18
 * ignores the returned cleanup and calls this with `null`, which does the same.
 */
export function useSharedRef<T>(own: React.MutableRefObject<T | null>, theirs: React.ForwardedRef<T>): React.RefCallback<T> {
  return React.useCallback(
    (node: T | null) => {
      own.current = node;
      if (typeof theirs === 'function') {
        const cleanup: unknown = theirs(node);
        if (node === null) return undefined;
        return () => {
          own.current = null;
          if (typeof cleanup === 'function') cleanup();
          else theirs(null);
        };
      }
      if (theirs !== null) theirs.current = node;
      return () => {
        own.current = null;
        if (theirs !== null) theirs.current = null;
      };
    },
    [own, theirs],
  );
}
