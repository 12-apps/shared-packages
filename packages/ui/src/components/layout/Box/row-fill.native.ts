import * as React from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

/** The static a component carries to have its `fullWidth` fill a row (`Button` does). */
export interface FillsRow {
  fillsRow?: boolean;
}

/**
 * The static of a component whose outer node takes `flex`, `grow` and `style`
 * from its element alone, so a row can read what it asks for (`Box`, `Stack`
 * and `Text`; a `fillsRow` one is read the same way). Never set it on a
 * component that sets any of them itself.
 */
export interface RowReadable {
  rowReadable?: boolean;
}

// React Native's own views that add no flex of their own. Not `ScrollView`,
// which grows and shrinks by default.
const PRIMITIVES: readonly unknown[] = [View, Text, Image, Pressable, TextInput];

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

/**
 * Whether the element says all there is about the room the child asks for. A
 * component of the caller's may set `flex` inside itself, a style function is
 * known only when pressed, and `display: 'contents'` hands the row the child's
 * own children.
 */
const readable = (child: Child): boolean => {
  const type = child.type as FillsRow & RowReadable;
  if (typeof child.props.style === 'function' || (ownStyle(child).display as string) === 'contents') return false;
  return type.fillsRow === true || type.rowReadable === true || PRIMITIVES.includes(child.type);
};

/** A child that asks for the row's free room (`flex` or `grow`, as a prop or in its style), or may. */
const mayClaimRoom = (child: Child): boolean => {
  if (!readable(child)) return true;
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

// Passed as separate arguments, which is how React learns that a list it did
// not get from JSX needs no keys of its own. The list itself is handed back: a
// list of one stays a list, so its item is not remounted when another joins it.
const keyed = (nodes: React.ReactNode[]): React.ReactNode => {
  React.createElement(React.Fragment, null, ...nodes);
  return nodes;
};

// Cloned in place, never through `React.Children.map`, which would rewrite the
// keys and remount the row's children when the box changes direction.
function fill(node: React.ReactNode): React.ReactNode {
  if (Array.isArray(node)) return keyed(node.map(fill));
  if (!React.isValidElement<ChildProps>(node)) return node;
  if (node.type === React.Fragment) return React.cloneElement(node, undefined, fill(node.props.children));
  return fills(node) ? React.cloneElement(node, { style: [styles.filled, node.props.style] }) : node;
}

const isIterable = (node: unknown): node is Iterable<React.ReactNode> =>
  typeof node === 'object' && node !== null && Symbol.iterator in node;

// A generator's children can be read once, and the row reads them before React
// does: every iterable that is not a list is turned into one first. What holds
// none is handed back untouched.
function settle(node: React.ReactNode): React.ReactNode {
  if (Array.isArray(node)) {
    const next = node.map(settle);
    return next.some((child, index) => child !== node[index]) ? keyed(next) : node;
  }
  if (React.isValidElement<ChildProps>(node) && node.type === React.Fragment) {
    const inner = settle(node.props.children);
    return inner === node.props.children ? node : React.cloneElement(node, undefined, inner);
  }
  return isIterable(node) ? Array.from(node, settle) : node;
}

/**
 * A row box's children with each `fullWidth` button told to fill the free room.
 * A column, and a row where some child asks for that room or cannot be read
 * (see `readable`), are returned as they came: the button keeps its stretch and
 * its content's width, so the other child is not squeezed. Only direct children
 * are told, so nothing below a child (a bare `View`, a wrapper) changes.
 */
export function fillRow(children: React.ReactNode, direction: ViewStyle['flexDirection']): React.ReactNode {
  if (!direction?.startsWith('row')) return children;
  const settled = settle(children);
  const row = items(settled);
  return row.some(fills) && !row.some(mayClaimRoom) ? fill(settled) : settled;
}
