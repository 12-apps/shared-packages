import { useTheme } from '@mui/material/styles';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** What the pinned foot reads off its host: what it takes of the scroller, in px, and the paint it sits on. */
export interface PinnedFootRoom {
  /** The foot's own height: one row of actions, or two when they stack or a label wraps. */
  readonly height: number;
  /** The scroller's bottom padding: a stuck foot stops above it, and content shows through under the foot. */
  readonly below: number;
  /** How much of `below` the foot covers: all of it, or up to the next thing the host draws after the foot. */
  readonly cover: number;
  /** The paint around the foot, as background layers, topmost first; empty when nothing around it paints. */
  readonly surface: string;
}

const NO_ROOM: PinnedFootRoom = { height: 0, below: 0, cover: 0, surface: '' };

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

/** A colour nothing shows through, as a computed style spells it: `rgb(…)`, or a colour function with no alpha. */
const isOpaque = (color: string): boolean => !color.startsWith('rgba(') && !color.includes('/');

const isPainted = (color: string): boolean => color !== '' && color !== 'transparent' && color !== 'rgba(0, 0, 0, 0)';

/**
 * What the nodes around `element` really paint behind it: each one's image and
 * colour, from the inside out, down to the first opaque colour. Read rather
 * than inferred from a theme or a class name, so a host that restyles its
 * surface is followed. A colour is repeated as a flat gradient, so a
 * translucent one lies over what is under it, as it does on screen.
 */
function surfaceUnder(element: HTMLElement): string {
  const layers: string[] = [];
  for (let box = element.parentElement; box !== null; box = box.parentElement) {
    if (isFlattened(box)) continue;
    const { backgroundColor: color, backgroundImage: image } = getComputedStyle(box);
    if (image !== '' && image !== 'none') layers.push(image);
    if (!isPainted(color)) continue;
    layers.push(`linear-gradient(${color}, ${color})`);
    if (isOpaque(color)) break;
  }
  return layers.join(', ');
}

/** A transition or an animation that stopped: what it painted last is what stays. */
const SETTLED = ['transitionend', 'transitioncancel', 'animationend', 'animationcancel'] as const;

const isBackgroundMoving = (animation: Animation): boolean =>
  (animation as CSSTransition).transitionProperty?.startsWith('background') === true && animation.playState === 'running';

/**
 * Calls `repaint` when a transition or an animation around `element` stops, and
 * once a frame while a background around it is transitioning, so the foot moves
 * with its surface. Heard on the document: one listener for every ancestor, and
 * no frame is asked for once nothing around is moving.
 */
function watchMotion(element: HTMLElement, repaint: () => void): () => void {
  const owner = element.ownerDocument;
  let frame = 0;
  const around = (event: Event): boolean => event.target instanceof Node && event.target.contains(element);
  const isMoving = (): boolean => {
    for (let box = element.parentElement; box !== null; box = box.parentElement) {
      if (box.getAnimations?.().some(isBackgroundMoving)) return true;
    }
    return false;
  };
  const follow = (): void => {
    repaint();
    frame = isMoving() ? requestAnimationFrame(follow) : 0;
  };
  const started = (event: Event): void => {
    if (frame === 0 && around(event) && (event as TransitionEvent).propertyName.startsWith('background')) {
      frame = requestAnimationFrame(follow);
    }
  };
  const settled = (event: Event): void => {
    if (around(event)) repaint();
  };
  owner.addEventListener('transitionrun', started, true);
  for (const type of SETTLED) owner.addEventListener(type, settled, true);
  // A watch that starts mid-transition has missed its `transitionrun`.
  if (isMoving()) frame = requestAnimationFrame(follow);
  return () => {
    owner.removeEventListener('transitionrun', started, true);
    for (const type of SETTLED) owner.removeEventListener(type, settled, true);
    cancelAnimationFrame(frame);
  };
}

/**
 * Calls `repaint` when a stylesheet is added, removed, rewritten or finishes
 * loading: the paint around a node can change with no node around it touched.
 */
function watchStylesheets(owner: Document, repaint: () => void): () => void {
  const sheets = new MutationObserver(repaint);
  sheets.observe(owner.head, { childList: true, subtree: true, characterData: true, attributes: true });
  const loaded = (event: Event): void => {
    if (event.target instanceof HTMLLinkElement) repaint();
  };
  owner.addEventListener('load', loaded, true);
  return () => {
    sheets.disconnect();
    owner.removeEventListener('load', loaded, true);
  };
}

/**
 * Calls `repaint` when the paint around `element` may have changed with no
 * render of the panel: a node around it restyled or done moving, a stylesheet
 * swapped, the window resized, or the system's colour scheme switched under a
 * theme that follows it in CSS. Returns what stops watching.
 */
function watchSurface(element: HTMLElement, repaint: () => void): () => void {
  const restyles = new MutationObserver(repaint);
  for (let box = element.parentElement; box !== null; box = box.parentElement) restyles.observe(box, { attributes: true });
  const unwatchMotion = watchMotion(element, repaint);
  const unwatchStylesheets = watchStylesheets(element.ownerDocument, repaint);
  const scheme = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  scheme?.addEventListener('change', repaint);
  window.addEventListener('resize', repaint);
  return () => {
    restyles.disconnect();
    unwatchMotion();
    unwatchStylesheets();
    scheme?.removeEventListener('change', repaint);
    window.removeEventListener('resize', repaint);
  };
}

/**
 * Measures the pinned foot in the host's scroller, which the panel does not
 * own: read, never written. Measured again when the foot changes size, and
 * when the scroller scrolls or something in it changes: that is what moves the
 * host's next node nearer to a foot that is stuck.
 * A panel with a box of its own clips the cover at its end. A flattened one
 * (`display: contents`) cannot, so there the next node is looked for.
 * The paint around the foot is read with it, before the first frame is drawn,
 * and again when the theme changes or `watchSurface` says it may have.
 * While nothing is pinned the ref stays empty and nothing is measured.
 */
export function usePinnedFoot(pinned: boolean): { foot: RefObject<HTMLDivElement | null>; room: PinnedFootRoom } {
  const foot = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(NO_ROOM);
  const theme = useTheme();
  useLayoutEffect(() => {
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
      const surface = surfaceUnder(element);
      setRoom((now) =>
        now.height === height && now.below === below && now.cover === cover && now.surface === surface
          ? now
          : { height, below, cover, surface },
      );
    };
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    const changes = new MutationObserver(measure);
    watch(element);
    measure();
    const unwatchSurface = watchSurface(element, measure);
    if (scroller !== null) {
      scroller.addEventListener('scroll', measure, { passive: true });
      changes.observe(scroller, { childList: true, subtree: true, attributeFilter: ['class', 'style', 'hidden'] });
    }
    return () => {
      sizes?.disconnect();
      changes.disconnect();
      unwatchSurface();
      scroller?.removeEventListener('scroll', measure);
    };
  }, [pinned, theme]);
  return { foot, room };
}
