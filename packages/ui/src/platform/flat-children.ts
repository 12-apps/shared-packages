import * as React from 'react';

/** One child and the key of the cell that holds it: the child's own (`Children.toArray` gives every element one), scoped by its Fragment. */
export interface FlatChild {
  key: string;
  child: React.ReactNode;
}

/**
 * A grid's children as CSS grid sees them: a Fragment is no box, so its
 * children are items of their own (`<>{cards}</>` lays out one card per cell
 * on the web), where `Children.toArray` would keep the Fragment as one child.
 */
export function flatChildren(children: React.ReactNode, scope = ''): FlatChild[] {
  return React.Children.toArray(children).flatMap((child, index) => {
    const key = `${scope}${React.isValidElement(child) && child.key !== null ? child.key : index}`;
    return React.isValidElement<{ children?: React.ReactNode }>(child) && child.type === React.Fragment
      ? flatChildren(child.props.children, `${key}/`)
      : [{ key, child }];
  });
}
