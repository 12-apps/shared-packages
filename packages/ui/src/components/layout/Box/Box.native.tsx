import * as React from 'react';
import { ScrollView, StyleSheet, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';

import { BOX_INERT_OPACITY } from './Box.base';
import { applyBelow, withContainer, type ContainerWidths } from './box-below';
import { ContainerScope, useContainerWidths } from './box-container.native';
import { contentWidth, nativeGridCells, resolveBoxGrid, trackFloor, type BoxGrid, type BoxGridCell, type HorizontalInsets } from './box-grid';
import { nativeBoxLayout, resolveBoxLayout, splitBoxProps, splitScrollLayout, type NativeBoxLayout } from './box-layout';
import type { BoxProps } from './Box.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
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

/** One grid item and its cell's key: the child's own key (`Children.toArray` gives every element one), scoped by its Fragment. */
interface GridItem {
  key: string;
  child: React.ReactNode;
}

/**
 * The grid's items as CSS grid sees them: a Fragment is no box, so its
 * children are items of their own (`<>{cards}</>` lays out one card per cell
 * on the web), where `Children.toArray` would keep the Fragment as one child.
 */
function gridItems(children: React.ReactNode, scope = ''): GridItem[] {
  return React.Children.toArray(children).flatMap((child, index) => {
    const key = `${scope}${React.isValidElement(child) && child.key !== null ? child.key : index}`;
    return React.isValidElement<{ children?: React.ReactNode }>(child) && child.type === React.Fragment
      ? gridItems(child.props.children, `${key}/`)
      : [{ key, child }];
  });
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

/** The fill under a style of the item's own, unless that style sizes the item. */
const withFill = (style: unknown): unknown => (sizedStyle(style) ? style : [FILL_CELL, style]);

/**
 * An item of auto height fills its cell, as a CSS grid item stretches over its
 * area: the row stretches the cell, `autoRows`' floor holds it up, and a grow
 * carries both to the child. As on the web, an item that sets its own height
 * (or grow, or aspect ratio) keeps it, and a grid that aligns its items
 * (`align` other than `stretch`) stretches none. A function style (a
 * `Pressable`'s) is called with its state, never wrapped. A DOM element or a
 * string is left as it is.
 */
function filling(child: React.ReactNode, stretch: boolean): React.ReactNode {
  if (!stretch || !React.isValidElement<BoxProps & { style?: unknown }>(child) || typeof child.type === 'string' || sizedBox(child)) return child;
  const own: unknown = child.props.style;
  if (typeof own === 'function') {
    const styleOf = own as (state: unknown) => unknown;
    return React.cloneElement(child, { style: (state: unknown) => withFill(styleOf(state)) } as Partial<BoxProps>);
  }
  return sizedStyle(own) ? child : React.cloneElement(child, { style: [FILL_CELL, own] } as Partial<BoxProps>);
}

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
  const stretch = align === undefined || align === 'stretch';
  const place = align === undefined ? undefined : PLACE_IN_CELL[align];
  // Before the measure the cells stack, still keeping the rows' floor.
  const floor = trackFloor(grid.autoRows);
  const stacked = floor === undefined ? undefined : { minHeight: floor };
  let column = 0;
  return gridItems(children).map(({ key, child }) => {
    const hidden = hiddenItem(child, widths);
    const cell = hidden ? HIDDEN : cells === null ? stacked : cells[column % grid.columns.length];
    if (!hidden) column += 1;
    return <View key={key} style={hidden || place === undefined ? cell : [cell, place]}>{filling(child, stretch)}</View>;
  });
}

/** Both handlers: the caller's own `onLayout`, and the measure a grid or a container needs. */
function bothLayouts(own: ((event: LayoutChangeEvent) => void) | undefined, measure: (event: LayoutChangeEvent) => void) {
  return (event: LayoutChangeEvent) => {
    own?.(event);
    measure(event);
  };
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
  const width = contentWidth(measured.width, StyleSheet.flatten([base, style]) as HorizontalInsets);
  const cells = grid === null ? null : nativeGridCells(grid, width, base.columnGap ?? base.gap ?? 0);
  const resolved: NativeBoxLayout = grid === null ? base : { ...base, ...(gridStyle(base, cells) as NativeBoxLayout) };
  const measures = grid !== null || layout.container !== undefined;
  const layoutHandler = measures ? { onLayout: bothLayouts(onLayout, measured.onLayout) } : onLayoutProp(onLayout);
  const inside = layout.container === undefined ? outer : withContainer(outer, layout.container, width);
  return { layout, rest, grid, cells, resolved, hidden, width, inside, layoutHandler };
}

const onLayoutProp = (onLayout: BoxProps['onLayout']) => (onLayout === undefined ? {} : { onLayout });

/** The accessibility, focus and look an `inert` or `focusable` box carries, and a box `below` hides. */
function boxStates(layout: ReturnType<typeof splitBoxProps>['layout'], hidden: boolean) {
  return {
    a11y: { ...(layout.inert ? INERT_A11Y : {}), ...(layout.focusable ? FOCUS_TARGET : {}) },
    extraStyle: [layout.inert ? styles.inert : null, hidden ? HIDDEN : null],
  };
}

export const Box = React.forwardRef<View, BoxProps>(({ children, style, onLayout, ...props }, ref) => {
  const { layout, rest, grid, cells, resolved, hidden, width, inside, layoutHandler } = useNativeBox(props, style, onLayout);
  const testID = resolveTestId(layout);
  const { a11y, extraStyle } = boxStates(layout, hidden);
  const inner = (
    <ContainerScope name={layout.container} width={width}>
      {grid === null ? children : gridChildren(children, grid, cells, inside, layout.align)}
    </ContainerScope>
  );

  if (!layout.scroll) {
    return (
      <View ref={ref} style={[resolved, ...extraStyle, style]} testID={testID} {...a11y} {...layoutHandler} {...rest}>
        {inner}
      </View>
    );
  }

  const { box, content } = splitScrollLayout(resolved);
  return (
    <View ref={ref} style={[box, ...extraStyle, style]} testID={testID} {...a11y} {...layoutHandler} {...rest}>
      <ScrollView style={styles.fill} contentContainerStyle={[styles.content, content]}
        testID={testID ? `${testID}-viewport` : undefined}>
        {inner}
      </ScrollView>
    </View>
  );
});

Box.displayName = 'Box';
