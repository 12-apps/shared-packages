import * as React from 'react';
import { PixelRatio, useWindowDimensions, type LayoutChangeEvent, type ViewStyle } from 'react-native';

import { keyboardOverlap, useKeyboardTop } from './keyboard-overlap.native';
import { placeByAnchor, type AnchorOrigin, type AnchorRect, type BoxSize, type Hold } from './anchor-placement';
import { standBySide, type AnchorStand, type PanelFit } from './anchor-side';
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
  /** What the window keeps over and under the panel at its tallest; `edgeGap` when left out. */
  capGap?: number | undefined;
  offsetY?: number | undefined;
  flip?: { vertical?: boolean; horizontal?: boolean } | undefined;
  /**
   * The side by the half of the window the anchor is in, and the panel kept to
   * the room there, answered in `maxHeight` (`anchor-side.ts`). `border` is what
   * the panel's own border adds to its content.
   */
  bySide?: { flip?: boolean | undefined; fit?: PanelFit | undefined; border?: number | undefined } | undefined;
  /** The window's x the panel's corner is held to, read on every render; `null` is the anchor's edge. */
  anchorX?: (() => number | null) | undefined;
  /**
   * Draw the panel at its anchor before its own size is known, instead of
   * holding it out of sight: for one that grows down and right from its anchor,
   * whose first place is its last one unless it flips or meets an edge.
   */
  eager?: boolean | undefined;
  /**
   * Place the panel in the window the soft keyboard leaves, and answer that
   * room in `covered`, for a panel that holds fields in the shared field
   * scroller. Off for one that lifts itself over the keyboard. Such a panel
   * caps its height to the window's height less `covered` and a `capGap`
   * at each end, answered in `maxHeight`: a size under that cap is kept across covers.
   */
  aboveKeyboard?: boolean | undefined;
  /**
   * The panel stays mounted while it is closed, so a reopen brings it no new
   * layout unless its size changes: its last size is kept on a reopen under
   * any cover whose room it fits. A panel mounted on each open always gets its
   * layout, and waits for it when the keyboard may have capped its last size.
   */
  keepMounted?: boolean | undefined;
}

export interface AnchoredPanel {
  /** The anchor is measured, so there is a place to open at. */
  measured: boolean;
  /** For the panel, whose parent must fill the window from its corner. */
  style: ViewStyle;
  onLayout: (event: LayoutChangeEvent) => void;
  /**
   * How much of the window's foot the soft keyboard covers, `0` while it is
   * down or without `aboveKeyboard`: the panel is placed in the window above it, and caps its height to
   * that room so the shared field scroller has less room and brings the
   * focused field into it.
   */
  covered: number;
  /** How tall the window above the keyboard and `bySide` let the panel be: the cap its last size is compared with. */
  maxHeight: number;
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

/**
 * `usePanelSize` for a panel the keyboard can cap: the size it has is answered
 * only once it is laid out on this open, or when it was last laid out under the
 * keyboard cover there is now, or when the keyboard caps it under neither cover.
 * A size the room above the keyboard capped is another size under another cover,
 * so a reopen is never placed by it (FUT-8660). One it did not cap is the same
 * under any cover: a panel kept mounted while closed is laid out again only when
 * its size changes, so waiting for a layout would hold it out of sight for good.
 * A height at the room may be capped or only that tall. A panel mounted on each
 * open waits for its mount layout to tell. One that `stays` mounted gets a layout
 * only when its size changes, so its size is answered whenever it fits the room
 * there is now: a capped one past that room changes size, so it gets its layout
 * and never paints past the keyboard.
 * `room` is the height the panel is capped to under a cover.
 */
function useCoveredPanelSize(
  open: boolean,
  covered: number,
  room: (covered: number) => number,
  stays: boolean,
): { panel: BoxSize | null; sized: boolean; onLayout: (event: LayoutChangeEvent) => void } {
  const { panel, onLayout: laidOut } = usePanelSize();
  // `fresh` while laid out since this open began; `under` the cover it was last laid out under.
  const [laid, setLaid] = React.useState<{ fresh: boolean; under: number } | null>(null);
  const coveredNow = React.useRef(covered);
  React.useLayoutEffect(() => {
    coveredNow.current = covered;
  });
  React.useEffect(() => {
    if (!open) setLaid((now) => (now === null || !now.fresh ? now : { ...now, fresh: false }));
  }, [open]);
  const onLayout = React.useCallback(
    (event: LayoutChangeEvent): void => {
      const under = coveredNow.current;
      setLaid((now) => (now !== null && now.fresh && now.under === under ? now : { fresh: true, under }));
      laidOut(event);
    },
    [laidOut],
  );
  // Within a pixel of the room counts as capped: a cap is rounded to the screen's pixels.
  const capped = (size: BoxSize, under: number): boolean => size.height >= room(under) - 1;
  const kept =
    panel !== null &&
    laid !== null &&
    (laid.fresh ||
      laid.under === covered ||
      (!capped(panel, laid.under) && !capped(panel, covered)) ||
      (stays && panel.height <= room(covered)));
  return { panel: kept ? panel : null, sized: panel !== null, onLayout };
}

/** The anchor's box, narrowed to the point `anchorX` names. */
function heldAt(rect: AnchorRect | null, anchorX: AnchoredPanelOptions['anchorX']): AnchorRect | null {
  const x = rect === null ? null : (anchorX?.() ?? null);
  return rect === null || x === null ? rect : { ...rect, x, width: 0 };
}

/** The side the panel stands on with so much of the window's foot covered. */
function standOf(options: AnchoredPanelOptions, anchor: AnchorRect, window: BoxSize): AnchorStand {
  const { anchorOrigin, transformOrigin, edgeGap, offsetY, bySide } = options;
  return standBySide({ anchor, window, anchorOrigin, transformOrigin, edgeGap, offsetY, ...bySide });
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
  const { open, anchor, edgeGap, capGap = edgeGap, flip, eager, aboveKeyboard, keepMounted } = options;
  const { width, height } = useWindowDimensions();
  // The modal the panel is drawn in fills the window, which the keyboard does not resize (`keyboard-overlap.native.ts`).
  // Only an open panel that asks listens: one that lifts itself reads the keyboard on its own.
  const covered = keyboardOverlap(height, useKeyboardTop(aboveKeyboard === true && open));
  const rect = heldAt(useMeasuredRect(open, anchor, isNoBox), options.anchorX);
  const standUnder = (under: number): AnchorStand | null =>
    rect === null ? null : standOf(options, rect, { width, height: height - under });
  const stand = standUnder(covered);
  const room = (under: number): number =>
    Math.min(height - under - 2 * capGap, standUnder(under)?.maxHeight ?? Infinity);
  const { panel, sized, onLayout } = useCoveredPanelSize(open, covered, room, keepMounted === true);
  // An eager panel is drawn at its anchor before its size is known only on its first open with no keyboard over
  // the window: a 0-high panel always fits under its anchor, so one that the keyboard would flip or push would be
  // drawn first under it. Otherwise it waits out of sight for its size, as any other panel does.
  const size = panel ?? (eager === true && !sized && covered === 0 ? NO_SIZE : null);
  const at =
    rect === null || stand === null || size === null
      ? OUT_OF_SIGHT
      : placeByAnchor({
          anchor: rect,
          panel: size,
          window: { width, height: height - covered },
          anchorOrigin: stand.anchorOrigin,
          transformOrigin: stand.transformOrigin,
          edgeGap,
          offsetY: stand.offsetY,
          flip,
        });
  return {
    measured: rect !== null,
    style: movedTo(at),
    onLayout,
    covered,
    maxHeight: room(covered),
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
