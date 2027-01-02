import type { BoxProps as MuiBoxProps } from '@mui/material/Box/index.js';
import type * as React from 'react';

import { BOX_BASE_KEYS, type BoxBaseProps, type BoxRadius, type BoxViewportHeight } from './Box.base';
import type { BoxCorner, BoxRemGap } from './box-corner';
import type { BoxElement } from './box-element';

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

/** `P` with every `maxHeight` MUI takes (a CSS string, a value per breakpoint, a theme function) beside the neutral ones. */
export type WithCssMaxHeight<P> = Omit<P, 'maxHeight'> & { maxHeight?: MuiBoxProps['maxHeight'] | BoxViewportHeight };

/**
 * The web `Box`: the neutral props, plus whatever MUI's `Box` accepts that they
 * do not already name. `sx` stays available — it is the web's escape hatch and
 * the reason nothing a web screen does today has to change.
 */
export type BoxProps = WithCssMaxHeight<BoxBaseProps> & Omit<MuiBoxProps, (typeof BOX_BASE_KEYS)[number] | 'children'>;

/** `P` with a `radius` that also takes a {@link BoxCorner}, and a `gap` that also takes a {@link BoxRemGap}. */
export type WithCorner<P> = Omit<P, 'radius' | 'gap'> & { radius?: BoxRadius | number | BoxCorner; gap?: number | BoxRemGap };

/**
 * One mapped object type out of an intersection. TypeScript gives an inline
 * callback no parameter type while it infers `E` through the intersection
 * itself, so the element props below are flattened.
 */
export type Flat<P> = { [K in keyof P]: P[K] };

/**
 * `E`'s events, on the DOM element `E` draws. For a union of elements this is
 * ONE handler on the union of their DOM types, never a union of handlers,
 * which would give an inline callback's parameter no type.
 */
type ElementEvents<E extends BoxElement> = Omit<React.DOMAttributes<HTMLElementTagNameMap[E]>, keyof BoxBaseProps | 'children'>;

/**
 * The props of a box drawn as `E`: the neutral props, MUI's system props and
 * `sx`, and `E`'s own attributes, events and `ref`.
 */
export type BoxElementProps<E extends BoxElement> = Flat<
  WithCorner<WithCssMaxHeight<BoxBaseProps>> &
    Omit<MuiBoxProps<E>, keyof BoxBaseProps | 'component' | 'children' | 'ref' | keyof ElementEvents<E>> &
    ElementEvents<E> & {
      component: E;
      ref?: React.Ref<HTMLElementTagNameMap[E]>;
    }
>;

/**
 * The calls `Box` and `Stack` take beyond the typed element one, ahead of
 * their plain props type `P`, which stays the LAST call signature (the one
 * `ComponentProps` and `Parameters` read back), so no code written against it
 * changes.
 */
export interface LayoutFallbacks<P> {
  /**
   * @deprecated `component` is typed for the elements of `BoxElement` only. A
   * control (`button`, `a`, `input`, `form`) has a component of its own.
   */
  (props: React.PropsWithoutRef<WithCorner<P>> & React.RefAttributes<HTMLDivElement> & { component: React.ElementType }): React.ReactNode;
  (props: React.PropsWithoutRef<WithCorner<P>> & React.RefAttributes<HTMLDivElement>): React.ReactNode;
}

interface TypedBox {
  <E extends BoxElement>(props: BoxElementProps<E>): React.ReactNode;
}

/** The web `Box`'s type: the typed elements, the fallbacks, then the plain component. */
export type BoxComponent = TypedBox &
  LayoutFallbacks<BoxProps> &
  React.ForwardRefExoticComponent<React.PropsWithoutRef<BoxProps> & React.RefAttributes<HTMLDivElement>>;
export type { BoxBasis, BoxMinWidth } from './box-layout';
