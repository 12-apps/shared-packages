import { useEffect, useRef, useState, type RefObject } from 'react';

/** What the pinned foot takes of its scroller, in px. */
export interface PinnedFootRoom {
  /** The foot's own height: one row of actions, or two when they stack or a label wraps. */
  readonly height: number;
  /** The scroller's bottom padding: a stuck foot stops above it, and content shows through under the foot. */
  readonly below: number;
  /** How much of `below` the foot covers: all of it, or up to the next thing the host draws after the foot. */
  readonly cover: number;
}

const NO_ROOM: PinnedFootRoom = { height: 0, below: 0, cover: 0 };

/** The nearest scroller around `element`; `null` when the page itself scrolls. */
function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (let box = element.parentElement; box !== null && box !== document.body; box = box.parentElement) {
    if (/auto|scroll|hidden|overlay/u.test(getComputedStyle(box).overflowY)) return box;
  }
  return null;
}

/** Whether an element has no box of its own: its children are laid out in the box around it. */
const isFlattened = (element: Element): boolean => getComputedStyle(element).display === 'contents';

/** The boxes `element` is laid out in, from the inside out, up to the scroller. */
function boxesAround(element: HTMLElement, scroller: HTMLElement): HTMLElement[] {
  const boxes: HTMLElement[] = [];
  for (let box = element.parentElement; box !== null; box = box.parentElement) {
    if (!isFlattened(box)) boxes.push(box);
    if (box === scroller) break;
  }
  return boxes;
}

/** What is laid out in a box: its children, and those of a flattened child in its place. A floating node takes no place there. */
function laidOutIn(box: Element): Element[] {
  return [...box.children].flatMap((node) => {
    if (isFlattened(node)) return laidOutIn(node);
    return /absolute|fixed/u.test(getComputedStyle(node).position) ? [] : [node];
  });
}

/** The CSS `order` of what is laid out in a box, which only a flex or a grid box follows. */
const orderIn = (box: Element, node: Element): number =>
  /flex|grid/u.test(getComputedStyle(box).display) ? Number(getComputedStyle(node).getPropertyValue('order')) || 0 : 0;

/** What a box draws after `item`, one of its own: by `order`, then by place in the DOM. */
function drawnAfter(item: Element, box: Element): Element[] {
  const nodes = laidOutIn(box);
  const own = orderIn(box, item);
  const place = nodes.indexOf(item);
  if (place === -1) return []; // It floats, so nothing is drawn after it.
  return nodes.filter((node, at) => orderIn(box, node) > own || (orderIn(box, node) === own && at > place));
}

/**
 * How far under the foot, as it is now, the host's next node starts. It is
 * looked for in every box from the foot out to the scroller, because the node
 * may follow the foot or any box that holds it. A node beside the foot, or one
 * that is hidden, is not under it.
 */
function distanceToNext(foot: HTMLElement, boxes: readonly HTMLElement[]): number {
  const own = foot.getBoundingClientRect();
  const distances = boxes
    .flatMap((box, level) => drawnAfter(boxes[level - 1] ?? foot, box))
    .map((node) => node.getBoundingClientRect())
    .filter((next) => next.height > 0 && next.right > own.left && next.left < own.right)
    .map((next) => Math.max(0, Math.floor(next.top - own.bottom)));
  return Math.min(...distances, Number.POSITIVE_INFINITY);
}

/**
 * Measures the pinned foot in the host's scroller, which the panel does not
 * own: read, never written. Measured again when the foot changes size, and
 * when the scroller scrolls or something in it changes: that is what moves the
 * host's next node nearer to a foot that is stuck.
 * A panel with a box of its own clips the cover at its end. A flattened one
 * (`display: contents`) cannot, so there the next node is looked for.
 * While nothing is pinned the ref stays empty and nothing is measured.
 */
export function usePinnedFoot(pinned: boolean): { foot: RefObject<HTMLDivElement | null>; room: PinnedFootRoom } {
  const foot = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(NO_ROOM);
  useEffect(() => {
    const element = foot.current;
    if (!pinned || element === null) return;
    const scroller = scrollerOf(element);
    const watched = new Set<Element>();
    const watch = (box: Element): void => {
      if (watched.has(box)) return;
      watched.add(box);
      sizes?.observe(box);
    };
    const coverOf = (below: number): number => {
      if (scroller === null || !isFlattened(element.parentElement!)) return below;
      const boxes = boxesAround(element, scroller);
      boxes.forEach(watch);
      return Math.min(below, distanceToNext(element, boxes));
    };
    const measure = (): void => {
      const height = Math.ceil(element.getBoundingClientRect().height);
      const below = scroller === null ? 0 : Number.parseFloat(getComputedStyle(scroller).paddingBottom) || 0;
      const cover = coverOf(below);
      setRoom((now) => (now.height === height && now.below === below && now.cover === cover ? now : { height, below, cover }));
    };
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    const changes = new MutationObserver(measure);
    watch(element);
    measure();
    if (scroller !== null) {
      scroller.addEventListener('scroll', measure, { passive: true });
      changes.observe(scroller, { childList: true, subtree: true, attributeFilter: ['class', 'style', 'hidden'] });
    }
    return () => {
      sizes?.disconnect();
      changes.disconnect();
      scroller?.removeEventListener('scroll', measure);
    };
  }, [pinned]);
  return { foot, room };
}
