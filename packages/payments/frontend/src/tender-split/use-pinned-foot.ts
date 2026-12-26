import { useEffect, useRef, useState, type RefObject } from 'react';

/** What the pinned foot takes of its scroller, in px. */
export interface PinnedFootRoom {
  /** The foot's own height: one row of actions, or two when they stack or a label wraps. */
  readonly height: number;
  /** The scroller's bottom padding: a stuck foot stops above it, and content shows through under the foot. */
  readonly below: number;
  /** How much of `below` the foot covers: all of it, or only the gap when the host draws a node of its own after the foot. */
  readonly cover: number;
}

const NO_ROOM: PinnedFootRoom = { height: 0, below: 0, cover: 0 };

/** The bottom padding of the nearest scroller around `element`; 0 when the page itself scrolls. */
function scrollerPaddingBelow(element: HTMLElement): number {
  for (let box = element.parentElement; box !== null && box !== document.body; box = box.parentElement) {
    const style = getComputedStyle(box);
    if (/auto|scroll|hidden|overlay/u.test(style.overflowY)) return Number.parseFloat(style.paddingBottom) || 0;
  }
  return 0;
}

/** The host's box around a flattened panel (`display: contents`), where the foot and the host's own nodes are neighbours; `null` when the panel has its own box. */
function flattenedInto(foot: HTMLElement): HTMLElement | null {
  let box = foot.parentElement;
  while (box !== null && getComputedStyle(box).display === 'contents') box = box.parentElement;
  return box === foot.parentElement ? null : box;
}

const orderOf = (element: Element): number => Number(getComputedStyle(element).getPropertyValue('order')) || 0;

/** Whether a node takes room in its box: a hidden or floating one is never next to the foot. */
function takesRoom(node: Element): boolean {
  const { display, position } = getComputedStyle(node);
  return display !== 'none' && position !== 'absolute' && position !== 'fixed';
}

/** Whether the host draws a node of its own after the foot in that box, by its CSS `order` and then by its place in the DOM. */
function isFollowedIn(box: HTMLElement, foot: HTMLElement): boolean {
  const own = orderOf(foot);
  return [...box.children].some((node) => {
    if (node.contains(foot) || !takesRoom(node)) return false;
    const order = orderOf(node);
    return order > own || (order === own && (foot.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
  });
}

/** How far the foot may cover without lying over a node the host draws after it. */
function coverOf(foot: HTMLElement, below: number): number {
  const box = flattenedInto(foot);
  if (box === null || !isFollowedIn(box, foot)) return below;
  return Math.min(below, Number.parseFloat(getComputedStyle(box).getPropertyValue('row-gap')) || 0);
}

/**
 * Measures the pinned foot in the host's scroller, which the panel does not
 * own: read, never written. Measured again whenever the foot, or the box a
 * flattened panel is drawn in, changes size, and when the host adds or removes
 * a node in that box.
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
      const cover = coverOf(element, below);
      setRoom((now) => (now.height === height && now.below === below && now.cover === cover ? now : { height, below, cover }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    const box = flattenedInto(element);
    const nodes = new MutationObserver(measure);
    if (box !== null) {
      observer.observe(box);
      nodes.observe(box, { childList: true });
    }
    return () => {
      observer.disconnect();
      nodes.disconnect();
    };
  }, [pinned]);
  return { foot, room };
}
