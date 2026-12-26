import { useEffect, useRef, useState, type RefObject } from 'react';

/** What the pinned foot takes of its scroller, in px. */
export interface PinnedFootRoom {
  /** The foot's own height: one row of actions, or two when they stack or a label wraps. */
  readonly height: number;
  /** The scroller's bottom padding: a stuck foot stops above it, and content shows through under the foot. */
  readonly below: number;
}

const NO_ROOM: PinnedFootRoom = { height: 0, below: 0 };

/** The bottom padding of the nearest scroller around `element`; 0 when the page itself scrolls. */
function scrollerPaddingBelow(element: HTMLElement): number {
  for (let box = element.parentElement; box !== null && box !== document.body; box = box.parentElement) {
    const style = getComputedStyle(box);
    if (/auto|scroll|hidden|overlay/u.test(style.overflowY)) return Number.parseFloat(style.paddingBottom) || 0;
  }
  return 0;
}

/**
 * Measures the pinned foot in the host's scroller, which the panel does not
 * own: read, never written. Measured again whenever the foot changes size.
 * While nothing is pinned the ref stays empty and nothing is measured.
 */
export function usePinnedFoot(pinned: boolean): { foot: RefObject<HTMLDivElement | null>; room: PinnedFootRoom } {
  const foot = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(NO_ROOM);
  useEffect(() => {
    const element = foot.current;
    if (!pinned || element === null) return;
    const measure = (): void => {
      const height = Math.ceil(element.getBoundingClientRect().height);
      const below = scrollerPaddingBelow(element);
      setRoom((now) => (now.height === height && now.below === below ? now : { height, below }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [pinned]);
  return { foot, room };
}
