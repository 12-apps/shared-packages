import * as React from 'react';
import { StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';

import type { BoxBaseProps } from './Box.base';
import { acts } from './box-flow-acts';
import { inertState } from './box-states.native';
import type { BoxProps } from './Box.types.native';
import { flatChildren, type FlatChild } from '../../../platform/flat-children';
import { wordsInside } from '../../../platform/words-around';

/** A `Box` or a `Stack` that draws no box, so what it holds are items of the parent, as a Fragment's children are. */
export const isUnboxed = (node: React.ReactElement): boolean =>
  (node.type as { rowReadable?: boolean }).rowReadable === true && (node.props as BoxBaseProps).flow === 'none';

/** One a grid may open to give each child a cell: not one that does anything besides look, nor one that draws dividers between them. */
const opensInGrid = (node: React.ReactElement): boolean => isUnboxed(node) && !acts(node.props as object) && !(node.props as { divider?: unknown }).divider;

/** One a row reads through: not one that puts a view round each child to shut it off. */
export const opensInRow = (node: React.ReactElement): boolean => isUnboxed(node) && shutOf(node.props as BoxProps) === null;

/** `inline`: at the start of its line, never stretched over it, unless the box says where it sits. */
export const flowSelf = ({ flow, alignSelf }: BoxBaseProps): { alignSelf?: 'flex-start' } =>
  flow === 'inline' && alignSelf === undefined ? { alignSelf: 'flex-start' } : {};

interface GridItem extends FlatChild {
  /** The item, under the words of every opened box that held it. */
  worded: (drawn: React.ReactNode) => React.ReactNode;
}

/** A grid's items: a box it opens gives each child a cell, and its `text` goes with each one. */
export const gridItems = (children: React.ReactNode, scope = ''): GridItem[] =>
  flatChildren(children, scope).flatMap(({ key, child }) =>
    React.isValidElement<BoxProps>(child) && opensInGrid(child)
      ? gridItems(child.props.children, `${key}/`).map((item) => ({ ...item, worded: (drawn: React.ReactNode) => wordsInside(child.props, item.worded(drawn)) }))
      : [{ key, child, worded: (drawn: React.ReactNode) => drawn }],
  );

const styles = StyleSheet.create({
  unboxed: { display: 'contents' },
  hidden: { display: 'none' },
  // The view that shuts a child off places nothing: an absolute child stays placed against the parent.
  shut: { position: 'static' },
});

/** The props of a `View` that shut off all it holds. */
const SHUTS = ['aria-hidden', 'accessibilityElementsHidden', 'importantForAccessibility', 'pointerEvents'] as const;

/**
 * What the box takes from its children, as props of the view each one is put
 * in, or `null` for a box that names none. The answer goes by the props
 * WRITTEN, not by their values: `inert={busy}` keeps its views while it is
 * `false`, so turning it never mounts the children again.
 */
function shutOf(box: BoxProps): ViewProps | null {
  const named = SHUTS.filter((key) => box[key] !== undefined);
  const touches = StyleSheet.flatten(box.style)?.pointerEvents;
  if (box.inert === undefined && named.length === 0 && touches === undefined) return null;
  const { a11y, style } = inertState(box.inert);
  const styled: ViewStyle | null = touches === undefined ? null : { pointerEvents: touches };
  return { ...a11y, ...Object.fromEntries(named.map((key) => [key, box[key]])), style: [styles.shut, style, styled] };
}

interface UnboxedProps extends ViewProps {
  /** The box's props as written, its element included. */
  box: BoxProps & { component?: unknown };
  hidden: boolean;
}

/**
 * `flow="none"`: the children, and nothing round them that lays out or draws.
 *
 * A box that does anything besides look keeps a view at `display: 'contents'`
 * with all of it: its handlers, its test id, its role, a `below` that may hide
 * it. A phone draws no native view for that one, so what must reach the
 * children there (`inert`, `aria-hidden`, `pointerEvents`) goes on a real view
 * round each child.
 */
export const Unboxed = React.forwardRef<View, UnboxedProps>(({ box, hidden, style, children, ...said }, ref) => {
  const shut = shutOf(box);
  const held = shut === null ? children : gridItems(children).map(({ key, child, worded }) => <View key={key} {...shut}>{worded(child)}</View>);
  if (ref === null && !acts(box)) return <>{held}</>;
  return <View ref={ref} {...said} style={[hidden ? styles.hidden : styles.unboxed, style]}>{held}</View>;
});

Unboxed.displayName = 'Unboxed';
