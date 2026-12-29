import * as React from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { opensInRow } from './box-flow.native';
import type { InlineLevel } from '../../../platform/inline-level';

/** The static a component carries to have its `fullWidth` fill a row (`Button` does). */
export interface FillsRow extends InlineLevel {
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
  inline?: boolean;
  tapSize?: number;
  flex?: number;
  grow?: number;
  style?: unknown;
  children?: React.ReactNode;
}

type Child = React.ReactElement<ChildProps>;

/** A child's own style; a function style (a `Pressable`'s) says nothing before it is pressed. */
const ownStyle = (child: Child): ViewStyle =>
  typeof child.props.style === 'function' ? {} : (StyleSheet.flatten(child.props.style as StyleProp<ViewStyle>) ?? {});

/**
 * The row's items, read without consuming anything: a Fragment, or a box that draws none and shuts nothing off, is no box, so its
 * children are items of the row. `null` where the children hold anything besides
 * elements, lists and plain values (an iterable that is not a list, a context, a
 * portal): reading one here could leave React nothing to draw, or throw.
 */
function items(node: React.ReactNode): Child[] | null {
  if (node === null || node === undefined || ['boolean', 'string', 'number'].includes(typeof node)) return [];
  if (React.isValidElement<ChildProps>(node)) return node.type === React.Fragment || opensInRow(node) ? items(node.props.children) : [node];
  if (!Array.isArray(node)) return null;
  const read = node.map(items);
  return read.every((list): list is Child[] => list !== null) ? read.flat() : null;
}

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

/**
 * A `fullWidth` button with no width of its own that is not `inline`: an inline
 * action keeps its label's width on a touch screen, as on the web. A `tapSize`
 * is a width of its own: the square wins over `fullWidth`.
 */
const ownsWidth = (child: Child): boolean => child.props.tapSize !== undefined || ownStyle(child).width !== undefined;

const fills = (child: Child): boolean =>
  (child.type as FillsRow).fillsRow === true && child.props.fullWidth === true && !child.props.inline && !ownsWidth(child);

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
  if (node.type === React.Fragment || opensInRow(node)) return React.cloneElement(node, undefined, fill(node.props.children));
  return fills(node) ? React.cloneElement(node, { style: [styles.filled, node.props.style] }) : node;
}

/**
 * A row box's children with each `fullWidth` button told to fill the free room.
 * A column, and a row where some child asks for that room or cannot be read
 * (see `items` and `readable`), are returned as they came: the button keeps its
 * stretch and its content's width, so the other child is not squeezed. Only
 * direct children are told, so nothing below a child (a bare `View`, a wrapper)
 * changes.
 */
export function fillRow(children: React.ReactNode, direction: ViewStyle['flexDirection']): React.ReactNode {
  if (!direction?.startsWith('row')) return children;
  const row = items(children);
  return row !== null && row.some(fills) && !row.some(mayClaimRoom) ? fill(children) : children;
}
