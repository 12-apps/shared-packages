import {
  BOX_BASE_KEYS,
  type BoxBaseProps,
  type BoxBorderStyle,
  type BoxDimension,
  type BoxJustify,
  type BoxLayer,
  type BoxOffset,
  type BoxRing,
  type BoxSize,
  type BoxTransformOrigin,
  type BoxPadding,
} from './Box.base';
import { flexAlign } from './box-align';
import { borderColorOf, groundInside, paintedOn } from './box-colors';
import { isLengthExpression, type BoxLengthExpression } from './box-expression';
import { withoutExpressions } from './box-expression.native-size';
import { BOX_FADED_OPACITY, BOX_GREYS, shadowOf, type BoxFilter } from './box-look';
import { parseRem } from './box-corner';
import { cornersLayout, radiusPx, type BoxCornersLayout } from './box-corners';
import type { WithoutPx } from './box-px';
import { writePx } from './box-px-write';
import type { InkTheme } from '../../../tokens/ink-for';
import { STACKED_OVERLAY_HEADROOM } from '../../../tokens/layers.core';
import { shadowAt } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';

/**
 * A width floor: a `BoxSize`, or `min-content`, the width of the box's
 * longest unbreakable piece (its longest word, for text). A wrapping label
 * that may shrink then stops there, and never breaks inside a word. Web only:
 * Yoga has no content-sized floor, so native draws the box as with no
 * `minWidth`.
 */
export type BoxMinWidth = BoxSize | 'min-content';

/**
 * Where a flex item starts before it grows or gives way: px, a percentage,
 * `auto` (the box's own size) or `min-content` (its longest word, for text).
 */
export type BoxBasis = BoxDimension | 'min-content';

/**
 * The resolved style, in React Native's property names.
 *
 * They are also valid CSS-in-JS names, and every number is px on the web and
 * dp on native, so ONE resolver feeds both `Box.tsx` (into `sx`) and
 * `Box.native.tsx` (into `style`). That is the alignment guarantee: there is no
 * second table of numbers for the native side to drift from.
 */
export interface BoxLayout extends BoxCornersLayout {
  display?: 'flex';
  flexDirection?: BoxBaseProps['direction'];
  alignItems?: 'flex-start' | 'center' | 'flex-end' | 'stretch' | 'baseline';
  justifyContent?: 'flex-start' | 'center' | 'flex-end' | 'space-between' | 'space-around' | 'space-evenly';
  flexWrap?: 'wrap';
  flex?: number;
  flexGrow?: number;
  flexShrink?: number;
  /** `min-content` is web only: native starts at 0 (`nativeBoxLayout`). */
  flexBasis?: BoxBasis;
  gap?: number;
  rowGap?: number;
  columnGap?: number;
  /** Spacing units resolved to px, or a `rem(N)` length as asked, which each renderer draws. */
  paddingTop?: BoxPadding;
  paddingRight?: BoxPadding | BoxLengthExpression;
  paddingBottom?: BoxPadding;
  paddingLeft?: BoxPadding;
  /** Spacing units resolved to px, or `auto` (the free room on that side). */
  marginTop?: number | 'auto';
  marginRight?: number | 'auto';
  marginBottom?: number | 'auto';
  marginLeft?: number | 'auto';
  alignSelf?: 'flex-start' | 'center' | 'flex-end' | 'stretch' | 'baseline';
  backgroundColor?: string;
  borderRadius?: number;
  borderWidth?: number;
  borderTopWidth?: number;
  borderRightWidth?: number;
  borderBottomWidth?: number;
  borderLeftWidth?: number;
  borderStyle?: BoxBorderStyle;
  borderColor?: string;
  width?: BoxSize;
  /** An expression, here and in `minHeight`, is web only (`nativeBoxLayout` drops it). */
  height?: BoxSize | BoxLengthExpression;
  minHeight?: BoxSize | BoxLengthExpression;
  /** `min-content` is web only (`nativeBoxLayout` drops it). */
  minWidth?: BoxMinWidth;
  maxWidth?: BoxSize;
  aspectRatio?: number;
  overflow?: 'hidden';
  /** Web only: native folds either into `overflow` (`nativeBoxLayout`). */
  overflowX?: 'hidden';
  overflowY?: 'hidden';
  outlineWidth?: number;
  outlineStyle?: 'solid';
  outlineColor?: string;
  outlineOffset?: number;
  /** `default` is native's `auto`, which has no `zoom-in`, `help` nor `not-allowed` (`nativeBoxLayout`). */
  cursor?: BoxBaseProps['cursor'];
  /** `shadow` in the absolute black; the web draws the host's own black over it (`box-roles.ts`). */
  boxShadow?: string;
  opacity?: number;
  /** `grayscale`, as CSS writes it; native keeps only the opacity of `faded` (`nativeBoxLayout`). */
  filter?: BoxFilter;
  /** A box's `scale`: the web writes it as `transform: scale(n)`, native as `transform: [{ scale }]`. */
  scale?: number;
  transformOrigin?: BoxTransformOrigin;
  position?: BoxBaseProps['position'];
  /** An expression only on a `sticky` box, which native draws in place with no offset (`nativeBoxLayout`). */
  top?: BoxOffset | BoxLengthExpression;
  right?: BoxOffset;
  bottom?: BoxOffset;
  left?: BoxOffset;
  zIndex?: number;
  /** Web only: `Box.native.tsx` drops it, since Yoga has no grid. */
  gridArea?: string;
}

/** `start` and `end` are the flex container's own, `center` is `center`, and the rest share out the free room. */
function justifyOf(justify: BoxJustify): BoxLayout['justifyContent'] {
  if (justify === 'center') return justify;
  return justify === 'start' || justify === 'end' ? `flex-${justify}` : `space-${justify}`;
}

const SPACED = { padding: 'p', margin: 'm' } as const;
const SIDE_AXIS = { top: 'y', right: 'x', bottom: 'y', left: 'x' } as const;

const SIDE_NAMES = Object.keys(SIDE_AXIS) as (keyof typeof SIDE_AXIS)[];

const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

/** Each side reads the most specific prop that is set: the side, then its axis, then the shorthand — the precedence MUI's `Box` gives `pt`/`py`/`p`. */
function spacingLayout(props: BoxBaseProps, theme: UiTheme): BoxLayout {
  const layout: Record<string, unknown> = {};
  for (const [name, letter] of Object.entries(SPACED)) {
    // eslint-disable-next-line no-restricted-syntax -- two names by four sides, always.
    for (const [side, axis] of Object.entries(SIDE_AXIS)) {
      const units = [side.charAt(0), axis, ''].map((end) => props[`${letter}${end}` as keyof BoxBaseProps]).find((value) => value !== undefined);
      // `auto` is a margin's only, `rem(N)` a padding's and an expression `pr`'s, which native's `applyBelow` has taken out.
      if (typeof units === 'number') layout[name + capital(side)] = theme.spacing(units);
      else if (units === 'auto' || parseRem(units) !== null || isLengthExpression(units)) layout[name + capital(side)] = units;
    }
  }
  return layout as BoxLayout;
}

const GAP_KEYS = ['gap', 'rowGap', 'columnGap'] as const;

/** The gaps, in spacing units: a flex container's and a grid's alike. A `rem(N)` gap is each platform's own to write (`remGapSx`, `remGapStyle`). */
function gapLayout(props: BoxBaseProps, theme: UiTheme): BoxLayout {
  const layout: BoxLayout = {};
  for (const key of GAP_KEYS) {
    const units = props[key];
    if (typeof units === 'number') layout[key] = theme.spacing(units);
  }
  return layout;
}

/** A box with `columns` or `rows`: a grid, which `box-grid.ts` lays out per renderer. */
export const isBoxGrid = (props: Pick<BoxBaseProps, 'columns' | 'rows'>): boolean =>
  props.columns !== undefined || props.rows !== undefined;

/** A box with any flex prop, which makes it a flex container. */
export const isBoxFlex = (props: BoxBaseProps): boolean =>
  [props.direction, props.align, props.justify, props.gap, props.rowGap, props.columnGap].some((value) => value !== undefined) ||
  props.wrap === true;

/**
 * A flex container whenever any flex prop is set; a plain box otherwise. A
 * grid takes the gaps and the alignment but is not made a flex column: each
 * renderer writes its own grid (`box-grid.ts`).
 */
function flexLayout(props: BoxBaseProps, theme: UiTheme): BoxLayout {
  const layout: BoxLayout = {};
  if (!isBoxFlex(props)) return layout;

  if (!isBoxGrid(props)) {
    layout.display = 'flex';
    layout.flexDirection = props.direction ?? 'column';
  }
  Object.assign(layout, gapLayout(props, theme));
  if (props.align !== undefined) layout.alignItems = flexAlign(props.align);
  if (props.justify !== undefined) layout.justifyContent = justifyOf(props.justify);
  if (props.wrap) layout.flexWrap = 'wrap';
  return layout;
}

/**
 * All three longhands or none: CSS's initial `flexShrink` is `1` and Yoga's is
 * `0`, so writing only the ones the caller set would shrink on the web and not
 * on native. With any of them set, `flex` is ignored — Yoga reads a positive
 * `flex` as a `0` basis even under an explicit `flexBasis: 'auto'`.
 */
function flexItemLayout(props: BoxBaseProps): BoxLayout {
  const self: BoxLayout = props.alignSelf === undefined ? {} : { alignSelf: flexAlign(props.alignSelf) };
  if (props.grow === undefined && props.shrink === undefined && props.basis === undefined) {
    return props.flex === undefined ? self : { ...self, flex: props.flex };
  }
  return { ...self, flexGrow: props.grow ?? 0, flexShrink: props.shrink ?? 1, flexBasis: props.basis ?? 'auto' };
}

/**
 * What the style takes under the prop's own name, as it was given. The sizes
 * are design px on both sides: `Box.tsx` writes them through `rem`, native
 * reads them as dp. `overflow` stays ahead of its two axes, which win over it.
 */
const SAME_NAME_KEYS = [
  'width', 'height', 'minHeight', 'minWidth', 'maxWidth',
  'position', 'aspectRatio', 'overflow', 'overflowX', 'overflowY', 'cursor', 'transformOrigin',
] as const;

function borderLayout(props: BoxBaseProps, theme: UiTheme, around: InkTheme): BoxLayout {
  if (!props.bordered) return {};
  // `borderStyle` spelled out: CSS defaults it to `none`, under which a
  // border-width computes to 0 and nothing paints. React Native's default is
  // `solid`, which is how a box can pass natively and vanish on the web.
  // A named edge zeroes the others first: a solid style with no width
  // draws CSS's `medium` (3px) on every side.
  const width = props.borderWidth ?? 1;
  const sides = typeof props.bordered === 'object' ? props.bordered : [props.bordered].filter((side) => side !== true);
  const layout: BoxLayout = {
    borderWidth: props.bordered === true ? width : 0,
    borderStyle: props.borderStyle ?? 'solid',
    borderColor: borderColorOf(theme, props.borderColor ?? 'divider', { step: props.borderStep, alpha: props.borderAlpha, inside: groundInside(theme, props), around }),
  };
  return Object.assign(layout, ...sides.map((side) => ({ [`border${capital(side)}Width`]: width })));
}

/** A ring outside the box ({@link BoxRing}): `primary` unless it names a colour, touching the border unless offset. */
export function ringLayout(ring: BoxRing, theme: UiTheme, around: InkTheme = theme): BoxLayout {
  return {
    outlineWidth: ring.width,
    outlineStyle: 'solid',
    outlineColor: borderColorOf(theme, ring.color ?? 'primary', { around }),
    outlineOffset: ring.offset ?? 0,
  };
}

function layerOf(theme: UiTheme, layer: BoxLayer): number {
  if (typeof layer === 'number') return layer;
  return layer === 'stackedOverlay' ? theme.zIndex.modal + STACKED_OVERLAY_HEADROOM : theme.zIndex[layer];
}

/** Where the box sits and how it looks there: offsets (a side over `inset`), layer, the ring outside it. */
function placementLayout(props: BoxBaseProps, theme: UiTheme, around: InkTheme): BoxLayout {
  const layout: BoxLayout = {};
  for (const side of SIDE_NAMES) {
    const own = props[side];
    const offset = (isLengthExpression(own) && props.position !== 'sticky' ? undefined : own) ?? props.inset;
    if (offset !== undefined) Object.assign(layout, { [side]: offset });
  }
  if (props.zIndex !== undefined) layout.zIndex = layerOf(theme, props.zIndex);
  if (props.outline !== undefined) Object.assign(layout, ringLayout(props.outline, theme, around));
  return { ...layout, ...lookLayout(props, theme) };
}

/** How see-through, how grey and how lifted the box is and how large it is drawn: `opacity` within 0-1 and a finite `scale` above 0. */
function lookLayout({ opacity, grayscale, scale, ...lit }: BoxBaseProps, theme: UiTheme): BoxLayout {
  const boxShadow = shadowOf(lit, theme, shadowAt);
  return {
    ...(opacity === undefined || Number.isNaN(opacity) ? {} : { opacity: Math.min(1, Math.max(0, opacity)) }),
    ...(grayscale ? { filter: BOX_GREYS[grayscale === 'faded' ? 'faded' : 'greys'] } : {}),
    ...(boxShadow === undefined ? {} : { boxShadow }),
    ...(scale === undefined || !Number.isFinite(scale) || scale <= 0 ? {} : { scale }),
  };
}

function surfaceLayout(props: BoxBaseProps, theme: UiTheme, around: InkTheme): BoxLayout {
  const layout: BoxLayout = flexItemLayout(props);
  const painted = paintedOn(theme, props);
  if (painted !== undefined) layout.backgroundColor = painted;
  const radius = radiusPx(props.radius, theme);
  if (radius !== undefined) layout.borderRadius = radius;
  Object.assign(layout, cornersLayout(props.corners, theme));
  Object.assign(layout, borderLayout(props, theme, around));
  for (const key of SAME_NAME_KEYS) {
    const given = props[key];
    if (given !== undefined) Object.assign(layout, { [key]: given });
  }
  if (props.area !== undefined) layout.gridArea = props.area;
  return { ...layout, ...placementLayout(props, theme, around) };
}

/** The style for a box's neutral props. Unset props produce no key at all. `around` is the theme that carries what is painted around the box: on the web MUI's. */
export function resolveBoxLayout(props: BoxBaseProps, theme: UiTheme, around: InkTheme = theme): BoxLayout {
  return { ...spacingLayout(props, theme), ...flexLayout(props, theme), ...surfaceLayout(props, theme, around) };
}

type NativePaddingKey = 'paddingTop' | 'paddingRight' | 'paddingBottom' | 'paddingLeft';
const PADDINGS: readonly NativePaddingKey[] = ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'];

/** What native's `View` style takes of a resolved layout: a box's own keys, never the web's, each `px(N)` its number. */
export interface NativeBoxLayout extends WithoutPx<Omit<BoxLayout, 'gridArea' | 'overflowX' | 'overflowY' | 'cursor' | 'scale' | 'filter' | 'position' | 'height' | 'minHeight' | 'minWidth' | 'flexBasis' | 'top' | NativePaddingKey>>, Partial<Record<NativePaddingKey, number>> {
  cursor?: 'pointer' | 'auto';
  height?: BoxDimension;
  minHeight?: BoxDimension;
  minWidth?: BoxDimension;
  flexBasis?: BoxDimension;
  top?: number | `${number}%`;
  maxHeight?: number | `${number}%`;
  position?: 'relative' | 'absolute';
  transform?: ({ scale: number } | { translateY: number } | { translateX: `${number}%` })[];
}

const NATIVE_POSITION = { relative: 'relative', absolute: 'absolute', fixed: 'absolute' } as const;

/** React Native has no `filter`: greys are not drawn, `faded` is its opacity. Nor has its pointer a `zoom-in`, `help` or `not-allowed`, and `default` is its `auto`. */
function nativeLook({ cursor, filter, opacity = 1 }: BoxLayout): Pick<NativeBoxLayout, 'cursor' | 'opacity'> {
  return {
    ...(filter === BOX_GREYS.faded ? { opacity: opacity * BOX_FADED_OPACITY } : {}),
    ...(cursor === 'pointer' ? { cursor } : cursor === 'default' ? { cursor: 'auto' } : {}),
  };
}

/**
 * The resolved layout as native draws it. `gridArea` names a CSS grid cell,
 * which Yoga has none of; React Native has one `overflow`, so clipping either
 * axis clips both; its pointer has no `default`, which is its `auto`. It has no
 * `sticky`: such a box is drawn in place, so its offsets must not shift it, and
 * CSS gives a `static` one none. Nor has it `fixed`: such a box is `absolute`,
 * against its parent. It works out no CSS expression, so a `height` or a
 * `minHeight` written as one is left out, with a warning in development.
 * Yoga sizes nothing from its longest word: a `min-content` floor is not
 * drawn, and a `min-content` basis starts at 0, so the box still gives way.
 */
export function nativeBoxLayout(layout: BoxLayout): NativeBoxLayout {
  const { gridArea: _gridArea, filter: _filter, overflowX, overflowY, cursor: _cursor, scale, position, ...rest } = layout;
  const native = writePx(withoutExpressions(rest), (px) => px) as NativeBoxLayout;
  // Native has no type scale in a style: a `rem(N)` padding is N dp.
  PADDINGS.forEach((side) => {
    const designPx = parseRem(rest[side]);
    if (designPx !== null) native[side] = designPx;
  });
  if (position === 'sticky' || position === 'static') SIDE_NAMES.forEach((side) => delete native[side]);
  else if (position !== undefined) native.position = NATIVE_POSITION[position];
  if (scale !== undefined) native.transform = [{ scale }];
  if (overflowX !== undefined || overflowY !== undefined) native.overflow = 'hidden';
  Object.assign(native, nativeLook(layout));
  if (rest.minWidth === 'min-content') delete native.minWidth;
  if (rest.flexBasis === 'min-content') native.flexBasis = 0;
  return native;
}

/** The keys a scrolling native box lays out INSIDE its `ScrollView`: what arranges the children. */
const CONTENT_KEYS = new Set<keyof BoxLayout>([
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'display', 'flexDirection', 'alignItems', 'justifyContent', 'flexWrap', 'gap', 'rowGap', 'columnGap',
]);

/**
 * A scrolling box split in two. The web paints ONE element, `overflowY: auto`.
 * A `View` does not scroll, so native puts a `ScrollView` inside the box: the
 * box keeps what sizes and paints it (margin, flex item, size, surface), and the
 * scrolling content takes what arranges the children (padding, direction, gap,
 * alignment) — React Native refuses `alignItems`/`justifyContent` on a
 * `ScrollView`'s own style.
 */
export function splitScrollLayout<L extends NativeBoxLayout | BoxLayout>(layout: L): { box: L; content: L } {
  const box: Record<string, unknown> = {};
  const content: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(layout)) {
    (CONTENT_KEYS.has(key as keyof BoxLayout) ? content : box)[key] = value;
  }
  return { box: box as L, content: content as L };
}

/** The neutral props on one side, everything else — the renderer's own — on the other. */
export function splitBoxProps<P extends BoxBaseProps>(
  props: P,
): { layout: BoxBaseProps; rest: Omit<P, (typeof BOX_BASE_KEYS)[number]> } {
  const layout: Record<string, unknown> = {};
  const rest: Record<string, unknown> = {};
  const own = new Set<string>([...BOX_BASE_KEYS, 'data-testid']);
  for (const [key, value] of Object.entries(props)) {
    (own.has(key) ? layout : rest)[key] = value;
  }
  return {
    layout: layout as BoxBaseProps,
    rest: rest as Omit<P, (typeof BOX_BASE_KEYS)[number]>,
  };
}
