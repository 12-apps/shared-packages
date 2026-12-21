import * as React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

/** The static a component carries to have its `fullWidth` fill a row (`Button` does). */
export interface FillsRow {
  fillsRow?: boolean;
}

interface ChildProps {
  fullWidth?: boolean;
  flex?: number;
  grow?: number;
  style?: unknown;
  children?: React.ReactNode;
}

type Child = React.ReactElement<ChildProps>;

/** A child's own style; a function style (a `Pressable`'s) says nothing before it is pressed. */
const ownStyle = (child: Child): ViewStyle =>
  typeof child.props.style === 'function' ? {} : (StyleSheet.flatten(child.props.style as StyleProp<ViewStyle>) ?? {});

/** The row's items: a Fragment is no box, so its children are items of the row. */
const items = (children: React.ReactNode): Child[] =>
  React.Children.toArray(children).flatMap((child) => {
    if (!React.isValidElement<ChildProps>(child)) return [];
    return child.type === React.Fragment ? items(child.props.children) : [child];
  });

/** A child that asks for the row's free room: `flex` or `grow`, as a prop or in its style. */
const claimsRoom = (child: Child): boolean => {
  const style = ownStyle(child);
  return [child.props.flex, child.props.grow, style.flex, style.flexGrow].some((value) => (value ?? 0) > 0);
};

/** A `fullWidth` button with no width of its own. */
const fills = (child: Child): boolean =>
  (child.type as FillsRow).fillsRow === true && child.props.fullWidth === true && ownStyle(child).width === undefined;

// Grows from its content's width, so it takes only room nothing else holds, and
// never more from a sibling than without it (`flexShrink` stays 0). Its
// `alignSelf: 'stretch'` (the row's height) is the button's own.
const styles = StyleSheet.create({ filled: { flexGrow: 1 } });

// Handed back as separate arguments, which is how React learns that a list it
// did not get from JSX needs no keys of its own.
const listed = (nodes: React.ReactNode[]): React.ReactNode =>
  React.createElement<{ children?: React.ReactNode }>(React.Fragment, null, ...nodes).props.children;

// Cloned in place, never through `React.Children.map`, which would rewrite the
// keys and remount the row's children when the box changes direction.
function fill(node: React.ReactNode): React.ReactNode {
  if (Array.isArray(node)) return listed(node.map(fill));
  if (!React.isValidElement<ChildProps>(node)) return node;
  if (node.type === React.Fragment) return React.cloneElement(node, undefined, fill(node.props.children));
  return fills(node) ? React.cloneElement(node, { style: [styles.filled, node.props.style] }) : node;
}

/**
 * A row box's children with each `fullWidth` button told to fill the free room.
 * A column, and a row where some child asks for that room itself, are returned
 * as they came: the button keeps its stretch and its content's width, so the
 * other child is not squeezed. Only direct children are told, so nothing below
 * a child (a bare `View`, a wrapper) changes.
 */
export function fillRow(children: React.ReactNode, direction: ViewStyle['flexDirection']): React.ReactNode {
  if (!direction?.startsWith('row')) return children;
  const row = items(children);
  return row.some(fills) && !row.some(claimsRoom) ? fill(children) : children;
}
