import * as React from 'react';
import { StyleSheet, View } from 'react-native';

import type { BoxBaseProps } from './Box.base';

interface MaybeUnboxed {
  flow?: BoxBaseProps['flow'];
  below?: BoxBaseProps['below'];
  divider?: React.ReactNode;
  onSubmit?: unknown;
}

/** A `Box` or a `Stack` that draws no box, so what it holds are items of the parent, as a Fragment's children are. */
export const isUnboxed = (node: React.ReactElement): boolean =>
  (node.type as { rowReadable?: boolean }).rowReadable === true && (node.props as MaybeUnboxed).flow === 'none';

/** One a grid may open to give each child a cell: not one that may hide them, that draws dividers between them, or whose `onSubmit` a button inside runs. */
export const opensInGrid = (node: React.ReactElement): boolean => {
  const { below, divider, onSubmit } = node.props as MaybeUnboxed;
  return isUnboxed(node) && below === undefined && !divider && onSubmit === undefined;
};

/** `inline`: at the start of its line, never stretched over it, unless the box says where it sits. */
export const flowSelf = ({ flow, alignSelf }: BoxBaseProps): { alignSelf?: 'flex-start' } =>
  flow === 'inline' && alignSelf === undefined ? { alignSelf: 'flex-start' } : {};

const styles = StyleSheet.create({ unboxed: { display: 'contents' }, hidden: { display: 'none' } });

/**
 * `flow="none"`: the children and nothing round them. A box that `below` may
 * hide keeps a view that lays nothing out, so crossing the width never
 * remounts them.
 */
export function Unboxed({ below, hidden, children }: Pick<BoxBaseProps, 'below'> & { hidden: boolean; children?: React.ReactNode }): React.ReactElement {
  if (below === undefined) return <>{children}</>;
  return <View style={hidden ? styles.hidden : styles.unboxed}>{children}</View>;
}
