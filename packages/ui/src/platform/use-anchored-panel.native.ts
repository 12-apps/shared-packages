import * as React from 'react';
import { PixelRatio, useWindowDimensions, type LayoutChangeEvent, type ViewStyle } from 'react-native';

import { placeByAnchor, type AnchorOrigin, type AnchorRect, type BoxSize, type Hold } from './anchor-placement';
import { placeOnSide, type Align, type Side, type SidePlace } from './side-placement';

/** What an anchor answers: a mounted host view measures itself in window coordinates. */
export interface MeasurableNode {
  measureInWindow?: (done: (x: number, y: number, width: number, height: number) => void) => void;
}

/** An anchor as a caller holds it: the node itself, or the ref it was given to. */
export type AnchorSource = MeasurableNode | React.RefObject<MeasurableNode | null> | null | undefined;

const CORNER: AnchorRect = { x: 0, y: 0, width: 0, height: 0 };

/** The view an anchor stands for now. */
export function nodeOf(source: AnchorSource): MeasurableNode | null {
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

/**
 * `useAnchorRect`, told which answers are no place: one of those is taken only
 * while there is no other since `active` began.
 */
function useMeasuredRect(
  active: boolean,
  source: AnchorSource,
  isNoPlace: (rect: AnchorRect) => boolean,
): AnchorRect | null {
  const [rect, setRect] = React.useState<AnchorRect | null>(null);
  React.useEffect(() => {
    if (!active) return setRect(null);
    const node = nodeOf(source);
    if (node?.measureInWindow === undefined) return setRect((now) => now ?? CORNER);
    let current = true;
    node.measureInWindow((x, y, width, height) => {
      if (!current) return;
      const next = { x, y, width, height };
      setRect((now) => (now !== null && (sameRect(now, next) || isNoPlace(next)) ? now : next));
    });
    return () => {
      current = false;
    };
  });
  return rect;
}

const everyBoxIsAPlace = (): boolean => false;

/**
 * The anchor's box in the window while `active`, `null` until it is measured,
 * and forgotten when `active` ends, so a panel never opens at the place it last
 * had. It is read again after every render of the caller, as MUI's `Popover`
 * does: the render that opened a banner over the anchor moves the panel too. A
 * caller that takes the window's size renders when that changes. An anchor that
 * cannot be measured any more keeps the last box it had; one that never could
 * be is the window's corner, so a panel opens there rather than never. An empty
 * box is a place like any other here, for a caller that measures a point.
 */
export function useAnchorRect(active: boolean, source: AnchorSource): AnchorRect | null {
  return useMeasuredRect(active, source, everyBoxIsAPlace);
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

/** The panel's own size, `null` until it is laid out. */
function usePanelSize(): { panel: BoxSize | null; onLayout: (event: LayoutChangeEvent) => void } {
  const [panel, setPanel] = React.useState<BoxSize | null>(null);

  const onLayout = React.useCallback((event: LayoutChangeEvent): void => {
    const next = event.nativeEvent.layout;
    setPanel((now) =>
      now !== null && now.width === next.width && now.height === next.height
        ? now
        : { width: next.width, height: next.height },
    );
  }, []);
  return { panel, onLayout };
}

/** Laid out at the window's corner and moved to its place. */
function movedTo(at: { x: Hold; y: Hold }): ViewStyle {
  return {
    position: 'absolute',
    left: 0,
    top: 0,
    transform: [
      { translateX: snapped(at.x.at) },
      { translateY: snapped(at.y.at) },
      ...(at.x.byEnd ? [{ translateX: '-100%' as const }] : []),
      ...(at.y.byEnd ? [{ translateY: '-100%' as const }] : []),
    ],
  };
}

/**
 * A panel beside its anchor. It is laid out at the window's corner and moved by
 * a transform, so the width its content takes never depends on where it lands.
 * A panel held by its right or bottom edge is moved back by its own size as a
 * percentage, which the renderer works out from the size it draws: one that
 * grows or shrinks stays on its anchor with no measure in between. Only a panel
 * the window's edge pushed off its anchor waits for the next `onLayout`. Only the
 * New Architecture resolves that percentage. An anchor that is unmounted or
 * hidden while the panel is open leaves the panel where it is.
 */
export function useAnchoredPanel(options: AnchoredPanelOptions): AnchoredPanel {
  const { open, anchor, anchorOrigin, transformOrigin, edgeGap, offsetY, flip, eager } = options;
  const { width, height } = useWindowDimensions();
  const rect = useMeasuredRect(open, anchor, isNoBox);
  const { panel, onLayout } = usePanelSize();
  const size = panel ?? (eager === true ? NO_SIZE : null);
  const at =
    rect === null || size === null
      ? OUT_OF_SIGHT
      : placeByAnchor({
          anchor: rect,
          panel: size,
          window: { width, height },
          anchorOrigin,
          transformOrigin,
          edgeGap,
          offsetY,
          flip,
        });
  return {
    measured: rect !== null,
    style: movedTo(at),
    onLayout,
  };
}

export interface SidePanelOptions {
  open: boolean;
  anchor: AnchorSource;
  side: Side;
  /** `center` when left out. */
  align?: Align | undefined;
  gap: number;
  edgeGap: number;
  /** How much of the window's foot is taken, by the keyboard. */
  covered: number;
}

export interface SidePanel {
  /** The anchor's box, `null` until it is measured. */
  anchorRect: AnchorRect | null;
  /** Where the panel stands, `null` until both boxes are measured. */
  place: SidePlace | null;
  /** For the panel, whose parent must fill the window from its corner. */
  style: ViewStyle;
  onLayout: (event: LayoutChangeEvent) => void;
}

/** `useAnchoredPanel` for a panel on one side of its anchor (`side-placement.ts`). */
export function useSidePanel({ open, anchor, side, align, gap, edgeGap, covered }: SidePanelOptions): SidePanel {
  const { width, height } = useWindowDimensions();
  const anchorRect = useMeasuredRect(open, anchor, isNoBox);
  const { panel, onLayout } = usePanelSize();
  const place =
    anchorRect === null || panel === null
      ? null
      : placeOnSide({ anchor: anchorRect, panel, window: { width, height: height - covered }, side, align, gap, edgeGap });
  return { anchorRect, place, style: movedTo(place ?? OUT_OF_SIGHT), onLayout };
}
