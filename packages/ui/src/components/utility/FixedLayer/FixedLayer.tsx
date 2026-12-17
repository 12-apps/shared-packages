import * as React from 'react';

import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme';
import { Portal } from '../Portal';
import type { FixedLayerBaseProps, FixedLayerEdge, FixedLayerWidth } from './FixedLayer.base';
import { setFixedLayerRoom } from './fixed-layer-room';

export type { FixedLayerBaseProps, FixedLayerEdge, FixedLayerWidth } from './FixedLayer.base';
export { FIXED_LAYER_ROOM_VAR, fixedLayerRoom } from './FixedLayer.base';

/** The web `FixedLayer`: the shared contract, nothing more. */
export type FixedLayerProps = FixedLayerBaseProps;

/** Where the column is on the screen: its content box's left edge and width, in px. */
export interface ColumnBox {
  left: number;
  width: number;
}

function computedLength(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * The element the layer is written in that is actually laid out: a
 * `display: contents` host measures 0×0 (ADR 0121, Expedição's courier bar
 * drawn zero pixels wide), so it is skipped for the box it fills.
 */
export function laidOutParent(anchor: Element): Element | null {
  let element = anchor.parentElement;
  while (element && window.getComputedStyle(element).display === 'contents') element = element.parentElement;
  return element;
}

/** The content box of `element` on the screen: inside its border and padding, where the page's own rows sit. */
export function contentBox(element: Element): ColumnBox {
  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);
  const startInset = computedLength(style.borderLeftWidth) + computedLength(style.paddingLeft);
  const endInset = computedLength(style.borderRightWidth) + computedLength(style.paddingRight);
  return { left: rect.left + startInset, width: Math.max(0, rect.width - startInset - endInset) };
}

/**
 * Follows the column the layer is written in: measured before paint, again
 * when the column resizes (a sidebar collapsing) and when the window does (the
 * column moving without resizing). `null` for `screen`, or before the anchor
 * is attached.
 */
function useColumnBox(anchor: React.RefObject<HTMLSpanElement | null>, width: FixedLayerWidth): ColumnBox | null {
  const [box, setBox] = React.useState<ColumnBox | null>(null);
  React.useLayoutEffect(() => {
    const element = width === 'column' && anchor.current ? laidOutParent(anchor.current) : null;
    if (!element) {
      setBox(null);
      return undefined;
    }
    const measure = (): void => {
      const next = contentBox(element);
      setBox((current) => (current && current.left === next.left && current.width === next.width ? current : next));
    };
    measure();
    window.addEventListener('resize', measure);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [anchor, width]);
  return box;
}

/**
 * Publishes the layer's height: to `onHeightChange` and to its edge's room
 * variable, each time it changes, and 0 (the part removed) when the layer
 * goes. Read after every render and on every resize of the layer itself.
 */
function useHeightReport(
  layer: HTMLDivElement | null,
  edge: FixedLayerEdge,
  onHeightChange: ((height: number) => void) | undefined,
): void {
  const report = React.useRef(onHeightChange);
  report.current = onHeightChange;
  const owner = React.useMemo(() => Symbol('FixedLayer'), []);
  const last = React.useRef<number | null>(null);

  const measure = React.useCallback(() => {
    if (!layer) return;
    const height = layer.getBoundingClientRect().height;
    if (height === last.current) return;
    last.current = height;
    setFixedLayerRoom(edge, owner, height);
    report.current?.(height);
  }, [layer, edge, owner]);

  React.useLayoutEffect(measure);

  React.useLayoutEffect(() => {
    if (!layer) return undefined;
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(layer);
    return () => {
      observer?.disconnect();
      last.current = null;
      setFixedLayerRoom(edge, owner, null);
      report.current?.(0);
    };
  }, [layer, edge, owner, measure]);
}

/** The safe-area inset of one side, as CSS: 0 where the device has none. */
const inset = (side: 'top' | 'right' | 'bottom' | 'left'): string => `env(safe-area-inset-${side}, 0px)`;

/** Horizontal placement: the measured column, else the whole screen (also before the column is measured). */
function horizontal(box: ColumnBox | null): React.CSSProperties {
  if (box) return { left: box.left, width: box.width };
  return { left: 0, right: 0, paddingLeft: inset('left'), paddingRight: inset('right') };
}

/**
 * The layer's inline style: fixed to `edge` with that edge's safe-area inset,
 * across `box` (the column) or the whole screen when it is null, at `zIndex`.
 * Exported for its test: jsdom drops `env()` values from a rendered style.
 */
export function fixedLayerStyle(edge: FixedLayerEdge, box: ColumnBox | null, zIndex: number): React.CSSProperties {
  return {
    position: 'fixed',
    [edge]: 0,
    ...horizontal(box),
    [edge === 'bottom' ? 'paddingBottom' : 'paddingTop']: inset(edge),
    zIndex,
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
  };
}

/**
 * A layer held to an edge of the SCREEN (the viewport), not to the scroller
 * the caller sits in: a floating bar such as an undo receipt. Portalled to
 * `document.body` through `Portal`, so no ancestor's scroll, `transform` or
 * container query re-anchors it, and drawn at `zIndex.appBar`: above the
 * page's content, under a Drawer, every Dialog and every toast.
 *
 * It takes no room in the page (ADR 0121). It publishes its height instead —
 * `onHeightChange`, and the `--ui-fixed-layer-<edge>` variable that
 * `fixedLayerRoom(edge)` reads — so the page's scroller pads the end of what it
 * scrolls and its last row clears the layer.
 *
 * With `width="column"` it spans the content box of the element it is written
 * in (followed as it resizes); with `screen`, the whole viewport. The edge's
 * safe-area inset pads it. It draws no surface: the children paint their own.
 */
export function FixedLayer({
  children,
  edge = 'bottom',
  width = 'column',
  onHeightChange,
  label,
  ...testIdProps
}: FixedLayerProps): React.JSX.Element {
  const theme = useUiTheme();
  const anchor = React.useRef<HTMLSpanElement | null>(null);
  const [layer, setLayer] = React.useState<HTMLDivElement | null>(null);
  // `document.body` once mounted, so the first paint already portals there and
  // no server render reaches for a `document`.
  const [container, setContainer] = React.useState<HTMLElement | null>(null);
  React.useLayoutEffect(() => setContainer(document.body), []);
  const box = useColumnBox(anchor, width);
  useHeightReport(layer, edge, onHeightChange);

  const style = fixedLayerStyle(edge, box, theme.zIndex.appBar);

  return (
    <>
      {/* Takes no room: `display: none` is no box and no flex item, only the way to the column. */}
      <span ref={anchor} hidden style={{ display: 'none' }} data-fixed-layer-anchor="" />
      {container ? (
        <Portal container={container}>
          <div
            ref={setLayer}
            role={label ? 'region' : undefined}
            aria-label={label}
            data-testid={resolveTestId(testIdProps)}
            data-ui-overlay=""
            data-fixed-layer-edge={edge}
            style={style}
          >
            {children}
          </div>
        </Portal>
      ) : null}
    </>
  );
}
