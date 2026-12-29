import { useTheme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { OnPage } from '../../../platform/on-page';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme';
import { surfaces } from '../../../tokens/surfaces';
import { Portal } from '../Portal';
import type { FixedLayerBaseProps, FixedLayerEdge, FixedLayerSurface, FixedLayerWidth } from './FixedLayer.base';
import { computedLength, useBoxLength, useMarginLength, useOffsetLength, widestPx } from './fixed-layer-lengths';
import { setFixedLayerRoom } from './fixed-layer-room';

export type { FixedLayerBaseProps, FixedLayerEdge, FixedLayerLevel, FixedLayerSurface, FixedLayerWidth } from './FixedLayer.base';
export { FIXED_LAYER_ROOM_VAR, fixedLayerRoom } from './FixedLayer.base';

/** The web `FixedLayer`: the shared contract, nothing more. */
export type FixedLayerProps = FixedLayerBaseProps;

/** Where the column is on the screen: its content box's left edge and width, in px. */
export interface ColumnBox {
  left: number;
  width: number;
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
 * goes. Read after every render and on every resize of the layer's content or
 * of `ruler`, as tall as the edge's safe-area inset: one that changes while the
 * layer shows moves only its padding or margin, which resizes no content. An
 * `offset` the page's variable sets is read again when the window resizes.
 */
function useHeightReport(
  layer: HTMLDivElement | null,
  ruler: React.RefObject<HTMLSpanElement | null>,
  edge: FixedLayerEdge,
  onHeightChange: ((height: number) => void) | undefined,
  offset: string,
): void {
  const report = React.useRef(onHeightChange);
  report.current = onHeightChange;
  const owner = React.useMemo(() => Symbol('FixedLayer'), []);
  const last = React.useRef<number | null>(null);

  const measure = React.useCallback(() => {
    if (!layer) return;
    // What it covers from its edge: a `margin` and an `offset` are outside the box, so they are added.
    const style = window.getComputedStyle(layer);
    const outside = computedLength(edge === 'bottom' ? style.marginBottom : style.marginTop) + (offset ? computedLength(style[edge]) : 0);
    const height = layer.getBoundingClientRect().height + outside;
    if (height === last.current) return;
    last.current = height;
    setFixedLayerRoom(edge, owner, height);
    report.current?.(height);
  }, [layer, edge, offset, owner]);

  React.useLayoutEffect(measure);

  React.useLayoutEffect(() => {
    if (!layer) return undefined;
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(layer);
    if (ruler.current) observer?.observe(ruler.current);
    // A page's own offset may move with the window (`offsetVar` set in a media query), which resizes no content.
    const follows = offset.startsWith('var(');
    if (follows) window.addEventListener('resize', measure);
    return () => {
      if (follows) window.removeEventListener('resize', measure);
      observer?.disconnect();
      last.current = null;
      setFixedLayerRoom(edge, owner, null);
      report.current?.(0);
    };
  }, [layer, ruler, edge, offset, owner, measure]);
}

/** The variable `AppFrame.Column` publishes: its docked bottom bar's height, safe area included. */
export const APP_BOTTOM_INSET_VAR = '--app-bottom-inset';

/**
 * The `--app-bottom-inset` in force where the layer is written, from `start`
 * up, and the element that sets it (the highest one carrying that value). A
 * custom property inherits through the DOM, and the layer is portalled out of
 * the column, so it is read here, at the anchor, and copied onto the layer.
 * `''` outside an `AppFrame.Column`.
 */
export function appBottomInset(start: Element | null): { value: string; setter: Element | null } {
  let value = '';
  let setter: Element | null = null;
  for (let element = start; element; element = element.parentElement) {
    const own = window.getComputedStyle(element).getPropertyValue(APP_BOTTOM_INSET_VAR).trim();
    if (value && own !== value) break;
    if (own) {
      value = own;
      setter = element;
    }
  }
  return { value, setter };
}

/**
 * Follows the column's `--app-bottom-inset` for a bottom layer: read before
 * paint, again when the window resizes (the narrowest width's shorter bar is a
 * media query), when the element setting it changes class or style (the bar
 * docks, or folds to its icons) and when `ruler` resizes: the value read has
 * the bar's own safe area already resolved to px. `''` for a top layer.
 */
function useAppBottomInset(
  anchor: React.RefObject<HTMLSpanElement | null>,
  edge: FixedLayerEdge,
  layer: HTMLDivElement | null,
  ruler: React.RefObject<HTMLSpanElement | null>,
): string {
  const [inset, setInset] = React.useState('');
  React.useLayoutEffect(() => {
    const start = edge === 'bottom' && anchor.current ? laidOutParent(anchor.current) : null;
    if (!start) {
      setInset('');
      return undefined;
    }
    let watched: MutationObserver | null = null;
    const read = (): void => {
      const { value, setter } = appBottomInset(start);
      setInset(value);
      watched?.disconnect();
      watched = setter && typeof MutationObserver !== 'undefined' ? new MutationObserver(read) : null;
      if (setter) watched?.observe(setter, { attributes: true, attributeFilter: ['class', 'style'] });
    };
    read();
    window.addEventListener('resize', read);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    // The ruler is drawn with the layer, after the first read.
    if (layer && ruler.current) observer?.observe(ruler.current);
    return () => {
      window.removeEventListener('resize', read);
      observer?.disconnect();
      watched?.disconnect();
    };
  }, [anchor, edge, layer, ruler]);
  return inset;
}

/** The safe-area inset of one side, as CSS: 0 where the device has none. */
const inset = (side: 'top' | 'right' | 'bottom' | 'left'): string => `env(safe-area-inset-${side}, 0px)`;

/**
 * The edge's padding: its safe-area inset, less what the docked bar under the
 * layer already covers (`clearance` includes the bar's own safe area), never
 * below 0.
 */
const edgePadding = (edge: FixedLayerEdge, clearance: string): string =>
  clearance ? `max(0px, calc(${inset(edge)} - ${clearance}))` : inset(edge);

/** The box no wider than `maxWidth`, centred on the screen, never past the `margin` and the safe area. */
function centred(margin: string, maxWidth: string): React.CSSProperties {
  const sides = `2 * ${margin || '0px'} + ${inset('left')} + ${inset('right')}`;
  return { left: 0, right: 0, width: `min(${maxWidth}, calc(100% - (${sides})))`, marginLeft: 'auto', marginRight: 'auto' };
}

/** Horizontal placement: the measured column, else the whole screen (also before the column is measured). */
function horizontal(box: ColumnBox | null, margin: string, maxWidth: string | undefined): React.CSSProperties {
  if (box) {
    const sides = margin ? { marginLeft: margin, marginRight: margin } : null;
    const room = Math.max(0, box.width - 2 * computedLength(margin));
    const width = Math.min(widestPx(maxWidth), room);
    return { left: box.left + (room - width) / 2, width, ...sides };
  }
  if (maxWidth) return centred(margin, maxWidth);
  if (!margin) return { left: 0, right: 0, paddingLeft: inset('left'), paddingRight: inset('right') };
  return { left: 0, right: 0, marginLeft: outside(margin, inset('left')), marginRight: outside(margin, inset('right')) };
}

/** The `margin` and a safe-area inset, both outside the layer's box. */
const outside = (margin: string, safeArea: string): string => `calc(${margin} + ${safeArea})`;

/** The held edge: its safe area is inside the box, or outside with the `margin` when there is one. */
function heldEdge(edge: FixedLayerEdge, clearance: string, margin: string): React.CSSProperties {
  const safeArea = edgePadding(edge, clearance);
  if (!margin) return { [edge === 'bottom' ? 'paddingBottom' : 'paddingTop']: safeArea };
  return { [edge === 'bottom' ? 'marginBottom' : 'marginTop']: outside(margin, safeArea) };
}

/**
 * The ruler {@link useHeightReport} and {@link useAppBottomInset} watch: as tall
 * as the edge's whole safe-area inset, also over a docked bar, whose clearance
 * the inset moves. Unseen, and out of the flow, so it takes no room and no taps.
 * Exported for its test, as {@link fixedLayerStyle} is.
 */
export function safeAreaRulerStyle(edge: FixedLayerEdge): React.CSSProperties {
  return { position: 'absolute', [edge]: 0, width: 0, height: inset(edge), visibility: 'hidden' };
}

/** Where and how the layer is drawn; see {@link fixedLayerStyle}. */
export interface FixedLayerPlacement {
  edge: FixedLayerEdge;
  /** The column's content box, or null for the whole screen. */
  box: ColumnBox | null;
  zIndex: number;
  /** A CSS length the layer stands on, off its edge: the column's `--app-bottom-inset`. `''` for none. */
  clearance?: string;
  /** The colour it paints, safe-area strip included; none: see-through. */
  background?: string;
  /** The length kept outside the box, in px, at the edge and both sides; none: `''`. */
  margin?: string;
  /** The CSS length it stands off its edge, in place of the margin, the safe area and the clearance there; none: `''`. */
  offset?: string;
  /** The widest the box grows, as a CSS length in rem or px, centred; none: it fills its width. */
  maxWidth?: string;
  /** The radius of its corners, as a CSS length. */
  radius?: string;
}

/**
 * The layer's inline style: fixed to `edge`, standing `clearance` off it,
 * across `box` (the column) or the whole screen when it is null, at `zIndex`.
 * The edge's safe-area inset is padding INSIDE the layer's own `background`,
 * so the strip is painted, never see-through; with a `margin` it is outside,
 * as the margin is, and the box touches no edge.
 * Exported for its test: jsdom drops `env()` values from a rendered style.
 */
export function fixedLayerStyle({
  edge,
  box,
  zIndex,
  clearance = '',
  background,
  margin = '',
  offset = '',
  maxWidth,
  radius,
}: FixedLayerPlacement): React.CSSProperties {
  return {
    position: 'fixed',
    [edge]: offset || clearance || 0,
    ...horizontal(box, margin, maxWidth),
    ...(offset ? null : heldEdge(edge, clearance, margin)),
    zIndex,
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    ...(background ? { backgroundColor: background } : null),
    ...(radius ? { borderRadius: radius } : null),
  };
}

/** The colour of `surface` as `Box`'s `bg` paints it on the web; undefined for none. */
function useSurfaceColour(surface: FixedLayerSurface | undefined): string | undefined {
  const muiTheme = useTheme();
  if (surface === 'raised' || surface === 'sunken') return surfaces(muiTheme)[surface];
  return surface ? muiTheme.palette.background[surface] : undefined;
}

/**
 * A layer held to an edge of the SCREEN (the viewport), not to the scroller
 * the caller sits in: a floating bar such as an undo receipt. Portalled to
 * `document.body` through `Portal`, so no ancestor's scroll, `transform` or
 * container query re-anchors it (`disablePortal` draws it in place instead), and
 * drawn at `zIndex.appBar`: above the page's content, under a Drawer, every
 * Dialog and every toast. `layer="modal"` draws it level with a Dialog, and
 * `layer="snackbar"` level with a toast.
 *
 * It takes no room in the page (ADR 0121). It publishes its height instead —
 * `onHeightChange`, and the `--ui-fixed-layer-<edge>` variable that
 * `fixedLayerRoom(edge)` reads — so the page's scroller pads the end of what it
 * scrolls and its last row clears the layer.
 *
 * With `width="column"` it spans the content box of the element it is written
 * in (followed as it resizes); with `screen`, the whole viewport. A bottom
 * layer written inside `AppFrame.Column` stands on the column's docked bottom
 * bar (`--app-bottom-inset`, AppFrame's contract for every floating overlay),
 * never over it. The edge's safe-area inset pads it inside its `surface`, so
 * a notched phone's strip is painted; `margin` keeps room, and that inset,
 * outside the box, where the page shows and takes the taps.
 */
export function FixedLayer({
  children,
  edge = 'bottom',
  width = 'column',
  onHeightChange,
  label,
  surface,
  margin = 0,
  offset,
  offsetVar,
  maxWidth,
  radius,
  layer: level = 'appBar',
  disablePortal = false,
  ...testIdProps
}: FixedLayerProps): React.JSX.Element {
  const theme = useUiTheme();
  const background = useSurfaceColour(surface);
  const anchor = React.useRef<HTMLSpanElement | null>(null);
  const ruler = React.useRef<HTMLSpanElement | null>(null);
  const [layer, setLayer] = React.useState<HTMLDivElement | null>(null);
  // `document.body` once mounted, so the first paint already portals there and
  // no server render reaches for a `document`.
  const [container, setContainer] = React.useState<HTMLElement | null>(null);
  React.useLayoutEffect(() => setContainer(document.body), []);
  const box = useColumnBox(anchor, width);
  const clearance = useAppBottomInset(anchor, edge, layer, ruler);
  const held = useOffsetLength(offset, offsetVar);
  useHeightReport(layer, ruler, edge, onHeightChange, held);

  const outer = useMarginLength(margin);
  const widest = useBoxLength(maxWidth);
  const corners = useBoxLength(radius);
  const style = fixedLayerStyle({ edge, box, zIndex: theme.zIndex[level], clearance, background, margin: outer, offset: held, maxWidth: widest, radius: corners });

  const drawn = (
    <div
      ref={setLayer}
      role={label ? 'region' : undefined}
      aria-label={label}
      data-testid={resolveTestId(testIdProps)}
      data-ui-overlay=""
      data-fixed-layer-edge={edge}
      style={style}
    >
      <OnPage veil={!surface}>{children}</OnPage>
      <span ref={ruler} aria-hidden="true" style={safeAreaRulerStyle(edge)} data-fixed-layer-ruler="" />
    </div>
  );

  return (
    <>
      {/* Takes no room: `display: none` is no box and no flex item, only the way to the column. */}
      <span ref={anchor} hidden style={{ display: 'none' }} data-fixed-layer-anchor="" />
      {disablePortal ? drawn : null}
      {!disablePortal && container ? <Portal container={container}>{drawn}</Portal> : null}
    </>
  );
}
