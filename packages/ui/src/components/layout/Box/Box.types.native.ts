import type * as React from 'react';
import type { StyleProp, View, ViewProps, ViewStyle } from 'react-native';

import type { BoxBaseProps, BoxRadius } from './Box.base';
import type { BoxCorner, BoxRemGap } from './box-corner';
import type { BoxElement, NativeElementAttributes } from './box-element';

export type { BoxCorner, BoxRemGap } from './box-corner';
export type { BoxCorners } from './box-corners';
export type { BoxLengthExpression } from './box-expression';
export type { BoxHang } from './box-hang';
export type { BoxHover } from './box-group-props';
export type { BoxShadow } from './box-look';
export type { BoxPx } from './box-px';
export type { BoxElement } from './box-element';

export type {
  BoxAlign,
  BoxBackground,
  BoxBorderColor,
  BoxBorderStep,
  BoxBorderStyle,
  BoxBorderWidth,
  BoxTransformOrigin,
  BoxBorderSide,
  BoxBaseProps,
  BoxDimension,
  BoxSize,
  BoxDirection,
  BoxFlow,
  BoxJustify,
  BoxLayer,
  BoxMargin,
  BoxPadding,
  BoxMaxHeight,
  BoxOffset,
  BoxPosition,
  BoxRadius,
  BoxReveal,
  BoxScrollMargin,
  BoxSpacingProps,
  BoxTint,
  BoxTintColor,
  BoxViewportHeight,
} from './Box.base';
export { BOX_BASE_KEYS } from './Box.base';

/** The native `Box`: the neutral props, plus a `View`'s own where they do not overlap. */
export type BoxProps = BoxBaseProps &
  Omit<ViewProps, keyof BoxBaseProps | 'style'> & {
    style?: StyleProp<ViewStyle>;
  };

/** `P` with a `radius` that also takes a {@link BoxCorner}, and a `gap` that also takes a {@link BoxRemGap}. */
export type WithCorner<P> = Omit<P, 'radius' | 'gap'> & { radius?: BoxRadius | number | BoxCorner; gap?: number | BoxRemGap };

/** `E`'s own attributes, none for an element that has none. */
type OwnAttributes<E extends BoxElement> = E extends keyof NativeElementAttributes ? NativeElementAttributes[E] : unknown;

/** The props of a box that is `E` on the web: the native box's, and `E`'s own attributes. */
export type BoxElementProps<E extends BoxElement> = WithCorner<BoxProps> &
  OwnAttributes<E> & { component: E; ref?: React.Ref<View> };

/**
 * The plain props with a corner, ahead of the plain component, which stays
 * the LAST call signature (the one `ComponentProps` and `Parameters` read back).
 */
export interface LayoutFallbacks<P> {
  (props: React.PropsWithoutRef<WithCorner<P>> & React.RefAttributes<View>): React.ReactNode;
}

interface TypedBox {
  <E extends BoxElement>(props: BoxElementProps<E>): React.ReactNode;
}

/** The native `Box`'s type: the typed elements, the corners, then the plain component. */
export type BoxComponent = TypedBox &
  LayoutFallbacks<BoxProps> &
  React.ForwardRefExoticComponent<React.PropsWithoutRef<BoxProps> & React.RefAttributes<View>>;
export type { BoxBasis, BoxMinWidth } from './box-layout';
