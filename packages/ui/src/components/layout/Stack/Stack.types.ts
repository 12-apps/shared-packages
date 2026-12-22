import type * as React from 'react';

import type { StackBaseProps } from './Stack.base';
import type { BoxElementProps, BoxProps, Flat, LayoutFallbacks, WithCorner, WithCssMaxHeight } from '../Box/Box.types';
import type { BoxElement } from '../Box/box-element';

export type { StackBaseProps } from './Stack.base';

export type StackProps = WithCssMaxHeight<StackBaseProps> & Omit<BoxProps, keyof StackBaseProps>;

/** The props of a stack drawn as `E` (see `BoxElementProps`). */
export type StackElementProps<E extends BoxElement> = Flat<
  WithCorner<WithCssMaxHeight<StackBaseProps>> & Omit<BoxElementProps<E>, keyof StackBaseProps>
>;

interface TypedStack {
  <E extends BoxElement>(props: StackElementProps<E>): React.ReactNode;
}

/** `Stack`'s type, built as `BoxComponent` is: the plain component stays the last call signature. */
export type StackComponent = TypedStack &
  LayoutFallbacks<StackProps> &
  React.ForwardRefExoticComponent<React.PropsWithoutRef<StackProps> & React.RefAttributes<HTMLDivElement>>;
