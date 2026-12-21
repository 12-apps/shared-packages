import * as React from 'react';
import { PixelRatio, useWindowDimensions, type LayoutChangeEvent, type ViewStyle } from 'react-native';

import { placeByAnchor, type AnchorOrigin, type AnchorRect, type BoxSize } from './anchor-placement';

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

/**
 * The anchor's box in the window while `active`, `null` until it is measured.
 * It is read again when the anchor or the window changes, and forgotten when
 * `active` ends, so a panel never opens at the place it last had. An anchor
 * that cannot be measured is the window's corner: the panel opens there rather
 * than never.
 */
export function useAnchorRect(active: boolean, source: AnchorSource): AnchorRect | null {
  const { width, height } = useWindowDimensions();
  const [rect, setRect] = React.useState<AnchorRect | null>(null);
  React.useEffect(() => {
    if (!active) return setRect(null);
    const node = nodeOf(source);
    if (node?.measureInWindow === undefined) return setRect(CORNER);
    let current = true;
    node.measureInWindow((x, y, w, h) => {
      if (current) setRect({ x, y, width: w, height: h });
    });
    return () => {
      current = false;
    };
  }, [active, source, width, height]);
  return rect;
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

/**
 * A panel beside its anchor. It is laid out at the window's corner and moved by
 * a transform, so the width its content takes never depends on where it lands.
 */
export function useAnchoredPanel(options: AnchoredPanelOptions): AnchoredPanel {
  const { open, anchor, anchorOrigin, transformOrigin, edgeGap, offsetY, flip, eager } = options;
  const { width, height } = useWindowDimensions();
  const rect = useAnchorRect(open, anchor);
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
    rect === null || size === null
      ? { x: OFF_WINDOW, y: OFF_WINDOW }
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
    style: {
      position: 'absolute',
      left: 0,
      top: 0,
      transform: [{ translateX: snapped(at.x) }, { translateY: snapped(at.y) }],
    },
    onLayout,
  };
}
