import * as React from 'react';
import { Platform, ScrollView, StyleSheet, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';

import { parseCorner } from './box-corner';
import { nativeElement } from './box-element';
import { BOX_INERT_OPACITY } from './Box.base';
import { applyBelow, withContainer, type ContainerWidths } from './box-below';
import { ContainerScope, useContainerWidths } from './box-container.native';
import { contentWidth, nativeGridCells, resolveBoxGrid, trackFloor, type BoxGrid, type BoxGridCell, type HorizontalInsets } from './box-grid';
import { nativeBoxLayout, resolveBoxLayout, splitBoxProps, splitScrollLayout, type NativeBoxLayout } from './box-layout';
import type { BoxComponent, BoxProps } from './Box.types.native';
import { fillRow, type RowReadable } from './row-fill.native';
import { flatChildren } from '../../../platform/flat-children';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { useMeasure } from '../WidthQuery/useMeasure.native';

// The scroller fills the box, and its content is at least the box's height, as
// the web's single scrolling element lays its children out against its own. Its
// basis is its content (`auto`), so a box with no height of its own is as tall
// as what it holds, as on the web; `minHeight: 0` lets a bounded box shrink it
// below that, and the content scrolls.
const styles = StyleSheet.create({
  fill: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minHeight: 0 },
  content: { flexGrow: 1 },
  // `inert`: the web's look (MUI's disabled opacity, no text selection), and nothing inside takes a touch.
  inert: { opacity: BOX_INERT_OPACITY, userSelect: 'none', pointerEvents: 'none' },
});

/**
 * What an `inert` box tells assistive technology: it is disabled, and what it
 * holds is out of the screen reader's reach, as the web's `inert` takes it out
 * of the accessibility tree: `importantForAccessibility` on Android
 * (TalkBack), `accessibilityElementsHidden` on iOS (VoiceOver).
 */
const INERT_A11Y = {
  accessibilityState: { disabled: true },
  'aria-disabled': true,
  importantForAccessibility: 'no-hide-descendants',
  accessibilityElementsHidden: true,
} as const;

/**
 * What a `focusable` box carries: `tabIndex={-1}`, focusable from code and
 * never a Tab stop (react-native-web writes it to the DOM; React Native reads
 * it on Android). Not `accessible`: on iOS that makes the box one VoiceOver
 * element and hides the controls inside it (a "Ver planos" button under the
 * message). A `View` draws no focus ring, so there is none to drop.
 */
const FOCUS_TARGET = { tabIndex: -1 } as const;

/** `below`'s `hidden`: out of the layout, as the web's `display: none`. */
const HIDDEN = { display: 'none' } as const;

/**
 * A grid box on native: a wrapping row of cells once measured (`Columns`'
 * arithmetic), a column of them before, spaced by the grid's gaps.
 */
function gridStyle(layout: NativeBoxLayout, cells: BoxGridCell[] | null): ViewStyle {
  const rowGap = layout.rowGap ?? layout.gap;
  if (cells === null) return { flexDirection: 'column', ...(rowGap === undefined ? {} : { rowGap }) };
  return { flexDirection: 'row', flexWrap: 'wrap', ...(rowGap === undefined ? {} : { rowGap }), columnGap: layout.columnGap ?? layout.gap ?? 0 };
}

/**
 * Whether `below` hides this grid item, read with the widths its own `Box`
 * will read, so a hidden item leaves the grid as a `display: none` item does on
 * the web: no cell, no gap, no share of the columns.
 */
const hiddenItem = (child: React.ReactNode, widths: ContainerWidths): boolean =>
  React.isValidElement<BoxProps>(child) && child.type === Box && child.props.below !== undefined
    && applyBelow(child.props, widths).hidden;

/** A size a grid item sets for itself, which CSS grid's stretch leaves alone (an aspect ratio too). */
const SIZE_KEYS = ['height', 'flex', 'flexGrow', 'aspectRatio'] as const;

const sizedStyle = (style: unknown): boolean => {
  const flat = StyleSheet.flatten(style as ViewStyle) as Record<string, unknown> | undefined;
  return flat !== undefined && SIZE_KEYS.some((key) => flat[key] !== undefined);
};

/** A child `Box` that sizes its own height, by its props or its style. */
const sizedBox = (child: React.ReactElement<BoxProps>): boolean =>
  child.type === Box && [child.props.height, child.props.grow, child.props.flex, child.props.aspectRatio].some((value) => value !== undefined);

/** A grid item's own `alignSelf`, when it is a `Box`. */
const ownAlign = (child: React.ReactNode): BoxProps['alignSelf'] =>
  React.isValidElement<BoxProps>(child) && child.type === Box ? child.props.alignSelf : undefined;

const AUTO_BLOCK_MARGINS = ['m', 'my', 'mt', 'mb'] as const;

/** A grid item `Box` with an auto top or bottom margin, which CSS grid reads as "do not stretch me". */
const autoBlockMargin = (child: React.ReactNode): boolean =>
  React.isValidElement<BoxProps>(child) && child.type === Box && AUTO_BLOCK_MARGINS.some((key) => child.props[key] === 'auto');

/**
 * How an item sits in its row, as CSS grid's `align-self` over the grid's
 * `align-items`: the item's own `alignSelf` wins over the grid's `align` (its
 * cell then spans the row's height whatever the grid's `align`), and
 * an auto top or bottom margin turns the stretch off (the margin then takes
 * the free room). The cell is a column, so the row's axis is the cell's
 * `justifyContent`, never the item's own `alignSelf` (that would be the
 * cell's horizontal axis).
 */
function itemPlacement(child: React.ReactNode, align: BoxProps['align']): { stretch: boolean; place: ViewStyle | undefined } {
  const self = ownAlign(child) ?? align ?? 'stretch';
  const placesItself = ownAlign(child) !== undefined || autoBlockMargin(child);
  // An item's own start is written, so it wins over a grid's center or end.
  const justify = ownAlign(child) === 'start' ? SELF_START : PLACE_IN_CELL[self];
  // An item that places itself spans its cell over the whole row, whatever the grid's `align`, so
  // the cell's `justifyContent` (or the item's auto margin) has the row's height to place it in.
  const place = placesItself ? { ...ROW_HIGH, ...justify } : justify;
  return { stretch: self === 'stretch' && !autoBlockMargin(child), place };
}

/**
 * An item of auto height fills its cell, as a CSS grid item stretches over its
 * area: the row stretches the cell, `autoRows`' floor holds it up, and a grow
 * carries both to the child. As on the web, an item that sets its own height
 * (or grow, or aspect ratio) keeps it, and an item that does not stretch (the
 * grid's `align` or its own `alignSelf` other than `stretch`, or an auto top or
 * bottom margin) is not filled. An item with its own `alignSelf` spans the
 * cell's width, as CSS grid's default `justify-self` does: its `alignSelf` is
 * placed by the cell (`itemPlacement`). A function style (a `Pressable`'s) is
 * called with its state, never wrapped. A DOM element or a string is left as
 * it is.
 */
function filling(child: React.ReactNode, stretch: boolean): React.ReactNode {
  if (!React.isValidElement<BoxProps & { style?: unknown }>(child) || typeof child.type === 'string') return child;
  const fill = stretch && !sizedBox(child);
  const across = ownAlign(child) === undefined ? null : ACROSS_CELL;
  if (!fill && across === null) return child;
  const dress = (style: unknown): unknown => [fill && !sizedStyle(style) ? FILL_CELL : null, style, across];
  const own: unknown = child.props.style;
  if (typeof own === 'function') {
    const styleOf = own as (state: unknown) => unknown;
    return React.cloneElement(child, { style: (state: unknown) => dress(styleOf(state)) } as Partial<BoxProps>);
  }
  return React.cloneElement(child, { style: dress(own) } as Partial<BoxProps>);
}

const SELF_START: ViewStyle = { justifyContent: 'flex-start' };

/** A cell as tall as its row, as a CSS grid area is, under a grid `align` that would shrink it. */
const ROW_HIGH: ViewStyle = { alignSelf: 'stretch' };

/** A grid item's own `alignSelf` turned back to the cell's full width (CSS grid's `justify-self: stretch`). */
const ACROSS_CELL = { alignSelf: 'stretch' } as const;

const FILL_CELL = { flexGrow: 1 } as const;

/**
 * Where a grid that aligns its items places each in its cell, as CSS grid's
 * `align-items` places an item in its row: the cell is a column, so its main
 * axis is the row's height (`autoRows`' floor, or the row's tallest cell).
 * Start and stretch leave the cell as it is.
 */
const PLACE_IN_CELL: Partial<Record<NonNullable<BoxProps['align']>, ViewStyle>> = {
  center: { justifyContent: 'center' },
  end: { justifyContent: 'flex-end' },
};

/**
 * Every child in a cell of its own, keyed by the child's key, so a re-measure
 * never remounts one. A child `below` hides keeps its cell `View`, drawn
 * `display: none` (no gap, no share of the columns), so crossing the line
 * never remounts it either.
 */
function gridChildren(children: React.ReactNode, grid: BoxGrid, cells: BoxGridCell[] | null, widths: ContainerWidths, align: BoxProps['align']): React.ReactNode {
  // Before the measure the cells stack, still keeping the rows' floor.
  const floor = trackFloor(grid.autoRows);
  const stacked = floor === undefined ? undefined : { minHeight: floor };
  let column = 0;
  return flatChildren(children).map(({ key, child }) => {
    const hidden = hiddenItem(child, widths);
    const cell = hidden ? HIDDEN : cells === null ? stacked : cells[column % grid.columns.length];
    if (!hidden) column += 1;
    const { stretch, place } = itemPlacement(child, align);
    return <View key={key} style={hidden || place === undefined ? cell : [cell, place]}>{filling(child, stretch)}</View>;
  });
}

/**
 * A {@link BoxCorner} as a `View` draws it: a multiple of the theme radius
 * (`radius.md`), `rem(N)` as N dp, and a percentage as React Native's own
 * percentage string.
 */
function cornerStyle(radius: unknown, theme: UiTheme): ViewStyle | null {
  const corner = parseCorner(radius);
  if (corner === null) return null;
  if (corner.unit === '%') return { borderRadius: `${corner.value}%` };
  return { borderRadius: corner.unit === 'x' ? corner.value * theme.radius.md : corner.value };
}

/** Both handlers: the caller's own `onLayout`, and the measure a grid or a container needs. */
function bothLayouts(own: ((event: LayoutChangeEvent) => void) | undefined, measure: (event: LayoutChangeEvent) => void) {
  return (event: LayoutChangeEvent) => {
    own?.(event);
    measure(event);
  };
}

/**
 * `androidElevation`, on Android only and only when the caller sets it: a
 * `zIndex` box that names none gets no new shadow and no new order.
 */
const elevationOf = (elevation: number | undefined): ViewStyle | null =>
  elevation === undefined || Platform.OS !== 'android' ? null : { elevation };

/** Each corner React Native draws: its two sides, and the logical names that also set it. */
const CORNERS = [
  ['borderTopLeftRadius', 'Top', 'Left', 'borderTopStartRadius', 'borderStartStartRadius'],
  ['borderTopRightRadius', 'Top', 'Right', 'borderTopEndRadius', 'borderStartEndRadius'],
  ['borderBottomLeftRadius', 'Bottom', 'Left', 'borderBottomStartRadius', 'borderEndStartRadius'],
  ['borderBottomRightRadius', 'Bottom', 'Right', 'borderBottomEndRadius', 'borderEndEndRadius'],
] as const;

/** The logical width that also sets a left or right border, read as `contentWidth` reads it. */
const LOGICAL_BORDER: Partial<Record<'Top' | 'Right' | 'Bottom' | 'Left', string>> = { Left: 'borderStartWidth', Right: 'borderEndWidth' };

/**
 * The web's `overflow: auto` clips a rounded scroller's content to its corner,
 * and leaves its focus ring and shadow alone. So the corner goes on the
 * `ScrollView`, which clips its own content, never on the `View` around it,
 * which would cut the scroller's ring and, on iOS, its own shadow.
 *
 * The scroller sits inside the box's border, so each of its corners is the
 * box's less the border, never below 0. Only a number reaches it: Android's
 * corner setter takes no string, so a percentage leaves that corner square.
 * A `style` with `overflow: 'visible'` asks for no clip.
 */
function scrollerCorner(...styles: Array<BoxProps['style']>): ViewStyle | null {
  const drawn: Record<string, unknown> = { ...StyleSheet.flatten(styles) };
  if (drawn.overflow === 'visible') return null;
  const border = (side: 'Top' | 'Right' | 'Bottom' | 'Left') =>
    (drawn[`border${side}Width`] ?? drawn[LOGICAL_BORDER[side] ?? ''] ?? drawn.borderWidth ?? 0) as number;
  const corners = CORNERS.flatMap(([corner, block, inline, ...logical]) => {
    const radius = [corner, ...logical, 'borderRadius'].map((key) => drawn[key]).find((value) => value !== undefined);
    if (typeof radius !== 'number' || radius === 0) return [];
    return [[corner, Math.max(0, radius - Math.min(border(block), border(inline)))]];
  });
  return corners.length === 0 ? null : (Object.fromEntries(corners) as ViewStyle);
}

/**
 * A scrolling box's `style`, its padding apart: padding arranges the content,
 * as the `p` props do, so the scroller fills the box and clips at its border,
 * as the web's `overflow: auto` does, and never cuts the padded content.
 *
 * A percentage is a share of the parent's width, which inside the box would be
 * the box's own. So when one side is a string, all the padding stays on the box
 * and the scroller, no longer at the border, is not `atBorder`.
 */
function splitStylePadding(style: BoxProps['style']): { around: ViewStyle; padding: ViewStyle; atBorder: boolean } {
  const flat: Record<string, unknown> = { ...StyleSheet.flatten(style) };
  const isPadding = ([key]: [string, unknown]) => key.startsWith('padding');
  const entries = Object.entries(flat);
  const padding = entries.filter(isPadding);
  if (padding.some(([, value]) => typeof value === 'string')) return { around: flat, padding: {}, atBorder: false };
  const around = entries.filter((entry) => !isPadding(entry));
  // An unset key must not reach the content, where it would erase a `p` prop's padding.
  const set = padding.filter(([, value]) => value !== undefined && value !== null);
  return { around: Object.fromEntries(around), padding: Object.fromEntries(set), atBorder: true };
}

const ACROSS = ['paddingLeft', 'paddingRight'] as const;
const DOWN = ['paddingTop', 'paddingBottom'] as const;

/** The physical sides a padding key of a `style` sets, whichever way the text runs. */
const PADDING_SIDES: Record<string, ReadonlyArray<(typeof ACROSS)[number] | (typeof DOWN)[number]>> = {
  padding: [...ACROSS, ...DOWN],
  paddingHorizontal: ACROSS,
  paddingInline: ACROSS,
  paddingVertical: DOWN,
  paddingBlock: DOWN,
  paddingTop: ['paddingTop'],
  paddingBlockStart: ['paddingTop'],
  paddingBottom: ['paddingBottom'],
  paddingBlockEnd: ['paddingBottom'],
  paddingLeft: ['paddingLeft'],
  paddingRight: ['paddingRight'],
};

/** The keys of a side whose place depends on the direction. */
const LOGICAL_PADDING = ['paddingStart', 'paddingEnd', 'paddingInlineStart', 'paddingInlineEnd'];

/**
 * The `p` props' padding, less what a `style`'s padding sets, so the `style`
 * wins as on the web. On the content container both are one node, where Yoga
 * lets a longhand beat the `style`'s shorthand, so the longhand goes. The
 * `style`'s own keys are never rewritten: Yoga keeps their order.
 *
 * A logical key names no fixed side, so the props' left and right are renamed
 * to start and end, as React Native's own right-to-left swap reads them, and
 * the `style`'s key then sets the same edge in either direction.
 */
function yieldToStylePadding<L extends NativeBoxLayout>(layout: L, padding: ViewStyle): L {
  const keys = Object.keys(padding);
  const result = { ...layout } as unknown as Record<string, unknown>;
  for (const side of keys.flatMap((key) => PADDING_SIDES[key] ?? [])) delete result[side];
  if (keys.some((key) => LOGICAL_PADDING.includes(key))) {
    const { paddingLeft, paddingRight, ...rest } = result;
    return {
      ...rest,
      ...(paddingLeft === undefined ? {} : { paddingStart: paddingLeft }),
      ...(paddingRight === undefined ? {} : { paddingEnd: paddingRight }),
    } as unknown as L;
  }
  return result as unknown as L;
}

/**
 * What `scroll="end"` adds to the `ScrollView`: the end kept in view on every
 * layout and content-size change, and taps that reach a control while the
 * keyboard is open.
 */
function useKeptEnd(keep: boolean) {
  const scroller = React.useRef<ScrollView>(null);
  if (!keep) return null;
  const toEnd = () => scroller.current?.scrollToEnd({ animated: false });
  return { ref: scroller, onLayout: toEnd, onContentSizeChange: toEnd, keyboardShouldPersistTaps: 'handled' } as const;
}

/**
 * The native `Box`: a `View` with the same resolved numbers the web `Box` puts
 * in `sx`. With `scroll`, the `View` holds a vertical `ScrollView` that takes
 * the layout arranging the children (see `splitScrollLayout`).
 */
/** Everything a native box resolves from its props: its own layout, the grid's cells, and what it measures. */
function useNativeBox(props: Omit<BoxProps, 'children' | 'style' | 'onLayout'>, style: BoxProps['style'], onLayout: BoxProps['onLayout']) {
  const theme = useUiTheme();
  const measured = useMeasure<View>();
  const outer = useContainerWidths();
  // `below`: the entries whose container is under their width, written over the box's own props.
  const { props: own, hidden } = applyBelow(props, outer);
  const { layout, rest } = splitBoxProps(own);
  const grid = resolveBoxGrid(layout);
  const base = nativeBoxLayout(resolveBoxLayout(layout, theme));
  // The content box, as the web's grid and container queries measure it (round 1 B1, B3).
  // A scroller's content holds the `style`'s padding and the props' together.
  const inset = layout.scroll ? yieldToStylePadding(base, splitStylePadding(style).padding) : base;
  const width = contentWidth(measured.width, StyleSheet.flatten([inset, style]) as HorizontalInsets);
  const cells = grid === null ? null : nativeGridCells(grid, width, base.columnGap ?? base.gap ?? 0);
  const resolved: NativeBoxLayout = grid === null ? base : { ...base, ...(gridStyle(base, cells) as NativeBoxLayout) };
  const measures = grid !== null || layout.container !== undefined;
  const layoutHandler = measures ? { onLayout: bothLayouts(onLayout, measured.onLayout) } : onLayoutProp(onLayout);
  const inside = layout.container === undefined ? outer : withContainer(outer, layout.container, width);
  const corner = cornerStyle(layout.radius, theme);
  return { layout, rest, grid, cells, resolved, corner, hidden, width, inside, layoutHandler };
}

const onLayoutProp = (onLayout: BoxProps['onLayout']) => (onLayout === undefined ? {} : { onLayout });

/** The accessibility, focus and look an `inert` or `focusable` box carries, and a box `below` hides. */
function boxStates(layout: ReturnType<typeof splitBoxProps>['layout'], hidden: boolean) {
  return {
    a11y: { ...(layout.inert ? INERT_A11Y : {}), ...(layout.focusable ? FOCUS_TARGET : {}) },
    extraStyle: [layout.inert ? styles.inert : null, hidden ? HIDDEN : null],
  };
}

/** `component` is typed by {@link BoxComponent} and is no part of the plain props. */
const BoxElementView = React.forwardRef<View, BoxProps & { component?: unknown }>(({ children, style, onLayout, component, ...props }, ref) => {
  const { layout, rest: ownRest, grid, cells, resolved, corner, hidden, width, inside, layoutHandler } = useNativeBox(props, style, onLayout);
  const { rest, heading } = nativeElement(component, ownRest);
  const testID = resolveTestId(layout);
  const { a11y, extraStyle } = boxStates(layout, hidden);
  const keptEnd = useKeptEnd(layout.scroll === 'end');
  const raised = elevationOf(layout.androidElevation);
  // A scroller's direction is its content's, which the caller's `style` (the outer view's) does not set.
  const direction = layout.scroll ? resolved.flexDirection : StyleSheet.flatten([resolved, style])?.flexDirection;
  const inner = (
    <ContainerScope name={layout.container} width={width}>
      {grid === null ? fillRow(children, direction) : gridChildren(children, grid, cells, inside, layout.align)}
    </ContainerScope>
  );

  if (!layout.scroll) {
    return (
      <View ref={ref} style={[resolved, raised, corner, ...extraStyle, style]} testID={testID} {...heading} {...a11y} {...layoutHandler} {...rest}>
        {inner}
      </View>
    );
  }

  const { box, content } = splitScrollLayout(resolved);
  const { around, padding, atBorder } = splitStylePadding(style);
  return (
    <View ref={ref} style={[box, raised, corner, ...extraStyle, around]} testID={testID} {...heading} {...a11y} {...layoutHandler} {...rest}>
      <ScrollView style={[styles.fill, atBorder && scrollerCorner(box, corner, style)]} contentContainerStyle={[styles.content, yieldToStylePadding(content, padding), padding]}
        testID={testID ? `${testID}-viewport` : undefined} {...keptEnd}>
        {inner}
      </ScrollView>
    </View>
  );
});

BoxElementView.displayName = 'Box';
(BoxElementView as RowReadable).rowReadable = true;

export const Box = BoxElementView as BoxComponent;
