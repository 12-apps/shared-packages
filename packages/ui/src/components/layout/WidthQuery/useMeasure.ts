import * as React from 'react';

import { nextSize, UNMEASURED, type MeasuredSize, type UseMeasureBase } from './useMeasure.base';

export type { MeasuredSize, UseMeasureBase } from './useMeasure.base';

/** The web `useMeasure` result: a ref for the element, and its size. */
export type UseMeasure<T extends Element = HTMLDivElement> = UseMeasureBase<
  React.RefObject<T | null>,
  { ref: React.RefObject<T | null> }
>;

const useIsoLayoutEffect = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect;

interface Observed {
  element: Element;
  observer: ResizeObserver | null;
}

/** A box as the observer or the element reports it; `{ width }` alone (a test's stub) reads height 0. */
const sizeOf = (box: { width: number; height?: number }): [number, number] => [box.width, box.height ?? 0];

type Read = (box: { width: number; height?: number }) => void;

/**
 * An entry's BORDER box, as the first read (`getBoundingClientRect`) and
 * native's `onLayout` report it, so a padded box measures the same on both
 * renderers; the content rect only where a browser gives no border box.
 */
function entrySize(entry: ResizeObserverEntry): { width: number; height: number } {
  // A browser before border-box sizes (Safari < 15.4) leaves the array undefined.
  const border = (entry.borderBoxSize as readonly ResizeObserverSize[] | undefined)?.[0];
  return border === undefined ? entry.contentRect : { width: border.inlineSize, height: border.blockSize };
}

/**
 * Reads `element` now, then on every resize; the observer, or `null` where
 * there is none and the first read stands.
 */
function watch(element: Element, read: Read): ResizeObserver | null {
  read(element.getBoundingClientRect());
  if (typeof ResizeObserver === 'undefined') return null;
  // An observer that reports no entry (a polyfill, a test's stub) reads the element itself.
  const observer = new ResizeObserver((entries: readonly ResizeObserverEntry[] | undefined) => {
    const entry = entries?.[entries.length - 1];
    read(entry === undefined ? element.getBoundingClientRect() : entrySize(entry));
  });
  observer.observe(element);
  return observer;
}

/**
 * The web `useMeasure`: the element's size is read in a layout effect, before
 * the browser paints, so the first frame already has it, and a
 * `ResizeObserver` keeps it current. The size is the border box, padding and
 * border included, on every read, as native's `onLayout` gives it; with no
 * entry the observer reads the element again. Where there is no
 * `ResizeObserver` the first size stands.
 *
 * The ref is checked after every render, so an element that mounts later,
 * or is swapped for another, is measured too; the observer is disconnected
 * when the element goes and when the component unmounts.
 */
export function useMeasure<T extends Element = HTMLDivElement>(): UseMeasure<T> {
  const ref = React.useRef<T | null>(null);
  const [size, setSize] = React.useState<MeasuredSize>(UNMEASURED);
  const observed = React.useRef<Observed | null>(null);
  // The size last kept, read outside the state setter: a resize that changes
  // nothing then sets nothing, so it renders nothing at all.
  const kept = React.useRef<MeasuredSize>(UNMEASURED);

  useIsoLayoutEffect(() => {
    const element = ref.current;
    if ((observed.current?.element ?? null) === element) return;
    observed.current?.observer?.disconnect();
    observed.current = null;
    if (element === null) return;
    const read: Read = (box) => {
      const next = nextSize(kept.current, ...sizeOf(box));
      if (next === kept.current) return;
      kept.current = next;
      setSize(next);
    };
    observed.current = { element, observer: watch(element, read) };
  });

  // React mounts twice in development (StrictMode): the record is forgotten
  // with the disconnect, so the second mount observes again.
  useIsoLayoutEffect(
    () => () => {
      observed.current?.observer?.disconnect();
      observed.current = null;
    },
    [],
  );

  const measureProps = React.useMemo(() => ({ ref }), []);
  return { ref, measureProps, width: size.width, height: size.height };
}
