import * as React from 'react';
import { PixelRatio, Platform, useWindowDimensions, type LayoutChangeEvent, type ViewStyle } from 'react-native';

import { placeByAnchor, type AnchorOrigin, type AnchorRect, type BoxSize, type Hold } from './anchor-placement';

/** What an anchor answers: a mounted host view measures itself in window coordinates. */
export interface MeasurableNode {
  measureInWindow?: (done: (x: number, y: number, width: number, height: number) => void) => void;
}

/** An anchor as a caller holds it: the node itself, or the ref it was given to. */
export type AnchorSource = MeasurableNode | React.RefObject<MeasurableNode | null> | null | undefined;

const CORNER: AnchorRect = { x: 0, y: 0, width: 0, height: 0 };

function nodeOf(source: AnchorSource): MeasurableNode | null {
  if (source === null || source === undefined) return null;
  return 'current' in source ? source.current : source;
}

/** What a device answers for a view that is unmounted or hidden: no box at all, at the window's corner. */
function isNoBox({ x, y, width, height }: AnchorRect): boolean {
  return x === 0 && y === 0 && width === 0 && height === 0;
}

function sameRect(a: AnchorRect, b: AnchorRect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

interface Point {
  x: number;
  y: number;
}

/** The part of a browser this file uses; React Native's own types have none of it. */
interface Browser {
  scrollX: number;
  scrollY: number;
  addEventListener: (type: 'scroll', listener: () => void, options: { passive: boolean }) => void;
  removeEventListener: (type: 'scroll', listener: () => void) => void;
}

/** The window whose document can scroll under a panel; a device has none. */
const browser = (): Browser | null => (Platform.OS === 'web' ? (globalThis as unknown as Browser) : null);

/** An anchor's box, and how it came to be there. */
interface Measured {
  rect: AnchorRect;
  /** How far the document was scrolled when the box was read. */
  scroll: Point;
  /** How far the document's scroll has moved the anchor since it last moved for another reason. */
  carried: Point;
}

const STILL: Point = { x: 0, y: 0 };

/** The next measure after `now`: a move that comes with a scroll of the document adds to what it carried. */
function measuredAfter(now: Measured | null, rect: AnchorRect, scroll: Point): Measured {
  if (now === null) return { rect, scroll, carried: STILL };
  const scrolled = now.scroll.x !== scroll.x || now.scroll.y !== scroll.y;
  if (sameRect(now.rect, rect)) return scrolled ? { ...now, scroll } : now;
  if (!scrolled) return { rect, scroll, carried: STILL };
  return {
    rect,
    scroll,
    carried: { x: now.carried.x + rect.x - now.rect.x, y: now.carried.y + rect.y - now.rect.y },
  };
}

/**
 * `useAnchorRect`, told which answers are no place: one of those is taken only
 * while there is no other since `active` began.
 */
function useMeasuredRect(
  active: boolean,
  source: AnchorSource,
  isNoPlace: (rect: AnchorRect) => boolean,
): Measured | null {
  const [measured, setMeasured] = React.useState<Measured | null>(null);
  React.useEffect(() => {
    if (!active) return setMeasured(null);
    const node = nodeOf(source);
    if (node?.measureInWindow === undefined) {
      return setMeasured((now) => now ?? { rect: CORNER, scroll: STILL, carried: STILL });
    }
    let current = true;
    const page = browser();
    const measure = (): void =>
      node.measureInWindow?.((x, y, width, height) => {
        if (!current) return;
        const next = { x, y, width, height };
        const scroll = page === null ? STILL : { x: page.scrollX, y: page.scrollY };
        setMeasured((now) => (now !== null && isNoPlace(next) ? now : measuredAfter(now, next, scroll)));
      });
    measure();
    page?.addEventListener('scroll', measure, { passive: true });
    return () => {
      current = false;
      page?.removeEventListener('scroll', measure);
    };
  });
  return measured;
}

const everyBoxIsAPlace = (): boolean => false;

/**
 * The anchor's box in the window while `active`, `null` until it is measured,
 * and forgotten when `active` ends, so a panel never opens at the place it last
 * had. It is read again after every render of the caller, as MUI's `Popover`
 * does: the render that opened a banner over the anchor moves the panel too. In
 * a browser it is also read when the document scrolls. A caller that takes the
 * window's size renders when that changes. An anchor that cannot be measured any
 * more keeps the last box it had; one that never could be is the window's
 * corner, so a panel opens there rather than never. An empty box is a place like
 * any other here, for a caller that measures a point.
 */
export function useAnchorRect(active: boolean, source: AnchorSource): AnchorRect | null {
  return useMeasuredRect(active, source, everyBoxIsAPlace)?.rect ?? null;
}

export interface AnchoredPanelOptions {
  open: boolean;
  anchor: AnchorSource;
  anchorOrigin: AnchorOrigin;
  transformOrigin: AnchorOrigin;
  edgeGap: number;
  offsetY?: number | undefined;
  flip?: { vertical?: boolean; horizontal?: boolean } | undefined;
  /**
   * Draw the panel at its anchor before its own size is known, instead of
   * holding it out of sight: for one that grows down and right from its anchor,
   * whose first place is its last one unless it flips or meets an edge.
   */
  eager?: boolean | undefined;
}

export interface AnchoredPanel {
  /** The anchor is measured, so there is a place to open at. */
  measured: boolean;
  /** For the panel, whose parent must fill the window from its corner. */
  style: ViewStyle;
  onLayout: (event: LayoutChangeEvent) => void;
}

/** Past any window: a panel waits here, laid out but not seen, until its place is known. */
const OFF_WINDOW = -100000;
const NO_SIZE: BoxSize = { width: 0, height: 0 };

/** A transform is not snapped to the screen's pixels as a layout position is: a fraction would blur the edges. */
const snapped = (length: number): number => PixelRatio.roundToNearestPixel(length);

const OUT_OF_SIGHT: { x: Hold; y: Hold } = { x: { at: OFF_WINDOW, byEnd: false }, y: { at: OFF_WINDOW, byEnd: false } };

/**
 * A panel beside its anchor. It is laid out at the window's corner and moved by
 * a transform, so the width its content takes never depends on where it lands.
 * A panel held by its right or bottom edge is moved back by its own size as a
 * percentage, which the renderer works out from the size it draws: one that
 * grows or shrinks stays on its anchor with no measure in between. Only a panel
 * the window's edge pushed off its anchor waits for the next `onLayout`. Only the
 * New Architecture resolves that percentage. An anchor that is unmounted or
 * hidden while the panel is open leaves the panel where it is. When the
 * document scrolls, the panel goes with its anchor as a part of the page would,
 * off the window too: its place is worked out where the anchor stood before the
 * scroll, and moved as far as the anchor was.
 */
export function useAnchoredPanel(options: AnchoredPanelOptions): AnchoredPanel {
  const { open, anchor, anchorOrigin, transformOrigin, edgeGap, offsetY, flip, eager } = options;
  const { width, height } = useWindowDimensions();
  const measured = useMeasuredRect(open, anchor, isNoBox);
  const { rect, carried } = measured ?? { rect: CORNER, carried: STILL };
  const [panel, setPanel] = React.useState<BoxSize | null>(null);

  const onLayout = React.useCallback((event: LayoutChangeEvent): void => {
    const next = event.nativeEvent.layout;
    setPanel((now) =>
      now !== null && now.width === next.width && now.height === next.height
        ? now
        : { width: next.width, height: next.height },
    );
  }, []);

  const size = panel ?? (eager === true ? NO_SIZE : null);
  const at =
    measured === null || size === null
      ? OUT_OF_SIGHT
      : placeByAnchor({
          anchor: { ...rect, x: rect.x - carried.x, y: rect.y - carried.y },
          panel: size,
          window: { width, height },
          anchorOrigin,
          transformOrigin,
          edgeGap,
          offsetY,
          flip,
        });
  return {
    measured: measured !== null,
    style: {
      position: 'absolute',
      left: 0,
      top: 0,
      transform: [
        { translateX: snapped(at.x.at + carried.x) },
        { translateY: snapped(at.y.at + carried.y) },
        ...(at.x.byEnd ? [{ translateX: '-100%' as const }] : []),
        ...(at.y.byEnd ? [{ translateY: '-100%' as const }] : []),
      ],
    },
    onLayout,
  };
}
