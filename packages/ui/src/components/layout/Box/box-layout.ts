import {
  BOX_BASE_KEYS,
  type BoxAlign,
  type BoxBaseProps,
  type BoxBorderColor,
  type BoxBorderSide,
  type BoxBorderStep,
  type BoxBorderStyle,
  type BoxDimension,
  type BoxJustify,
  type BoxLayer,
  type BoxOffset,
  type BoxRing,
  type BoxTint,
  type BoxTransformOrigin,
} from './Box.base';
import { isSurface, paintsFill, paintsPaper, SURFACE_SLOT } from './box-paper';
import { writePx, type BoxPx, type WithoutPx } from './box-px';
import { alpha, blend } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { paperEdge } from '../../../tokens/field-edge.core';
import { STACKED_OVERLAY_HEADROOM } from '../../../tokens/layers.core';
import type { UiTheme } from '../../../tokens/theme';

/**
 * The resolved style, in React Native's property names.
 *
 * They are also valid CSS-in-JS names, and every number is px on the web and
 * dp on native, so ONE resolver feeds both `Box.tsx` (into `sx`) and
 * `Box.native.tsx` (into `style`). That is the alignment guarantee: there is no
 * second table of numbers for the native side to drift from.
 */
export interface BoxLayout {
  display?: 'flex';
  flexDirection?: BoxBaseProps['direction'];
  alignItems?: 'flex-start' | 'center' | 'flex-end' | 'stretch' | 'baseline';
  justifyContent?: 'flex-start' | 'center' | 'flex-end' | 'space-between' | 'space-around' | 'space-evenly';
  flexWrap?: 'wrap';
  flex?: number;
  flexGrow?: number;
  flexShrink?: number;
  flexBasis?: BoxDimension;
  gap?: number;
  rowGap?: number;
  columnGap?: number;
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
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
  width?: BoxDimension;
  height?: BoxDimension;
  minHeight?: BoxDimension | BoxPx;
  minWidth?: BoxDimension;
  maxWidth?: BoxDimension;
  aspectRatio?: number;
  overflow?: 'hidden';
  /** Web only: native folds either into `overflow` (`nativeBoxLayout`). */
  overflowX?: 'hidden';
  overflowY?: 'hidden';
  outlineWidth?: number;
  outlineStyle?: 'solid';
  outlineColor?: string;
  outlineOffset?: number;
  /** `default` is native's `auto` (`nativeBoxLayout`). */
  cursor?: 'pointer' | 'default';
  opacity?: number;
  /** `grayscale`, as CSS writes it; web only (`nativeBoxLayout` drops it). */
  filter?: 'grayscale(1)';
  /** A box's `scale`: the web writes it as `transform: scale(n)`, native as `transform: [{ scale }]`. */
  scale?: number;
  transformOrigin?: BoxTransformOrigin;
  position?: BoxBaseProps['position'];
  top?: BoxOffset;
  right?: BoxOffset;
  bottom?: BoxOffset;
  left?: BoxOffset;
  zIndex?: number;
  /** Web only: `Box.native.tsx` drops it, since Yoga has no grid. */
  gridArea?: string;
}

const ALIGN: Record<BoxAlign, NonNullable<BoxLayout['alignItems']>> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  stretch: 'stretch',
  baseline: 'baseline',
};

const JUSTIFY: Record<BoxJustify, NonNullable<BoxLayout['justifyContent']>> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  between: 'space-between',
  around: 'space-around',
  evenly: 'space-evenly',
};

/** How much of the body ink `inverse-opaque` mixes into the paper. */
const INVERSE_OPAQUE_STRENGTH = 0.9;

function background(theme: UiTheme, bg: NonNullable<BoxBaseProps['bg']>): string {
  if (bg === 'transparent') return 'transparent';
  // The body ink as a solid ground: dark by day, light by night (`Text`'s `ink="inverse"` reads on it).
  if (bg === 'inverse') return theme.palette.text.primary;
  if (bg === 'inverse-opaque') return blend(theme.palette.background.paper, theme.palette.text.primary, INVERSE_OPAQUE_STRENGTH); // Flat on the paper: nothing shows through.
  // The theme's own action grounds, not a tint that approximates them.
  if (bg === 'selected' || bg === 'hover') return theme.palette.action[bg];
  if (isSurface(bg)) return theme.palette.background[SURFACE_SLOT[bg]];
  return tintOf(theme.palette[bg]); // A surface, not a control: as typed, and what it holds is drawn on that.
}

/** What the box lays under its content, as `OnPageTheme` takes it: a surface of the page, or a colour of its own. No `fill` where no `bg` is stated. */
export const boxGround = (props: Pick<BoxBaseProps, 'bg' | 'tint'>, theme: UiTheme): { paper: boolean; fill?: string | null } => ({
  paper: paintsPaper(props), fill: 'bg' in props ? (paintsFill(props) && props.bg !== undefined ? background(theme, props.bg) : null) : undefined,
});

/** The wash's colour at its alpha, the same string on both renderers: the brand as typed, so a fill that moved does not darken it. */
function washOf(theme: UiTheme, tint: BoxTint): string {
  return alpha(tint.color === 'text' ? theme.palette.text.primary : tintOf(theme.palette[tint.color]), tint.alpha);
}

type SpacingKey = keyof Pick<
  BoxLayout,
  | 'paddingTop' | 'paddingRight' | 'paddingBottom' | 'paddingLeft'
  | 'marginTop' | 'marginRight' | 'marginBottom' | 'marginLeft'
>;

/** Each side reads the most specific prop that is set: the side, then its axis, then the shorthand — the precedence MUI's `Box` gives `pt`/`py`/`p`. */
const SIDES: ReadonlyArray<readonly [SpacingKey, ReadonlyArray<keyof BoxBaseProps>]> = [
  ['paddingTop', ['pt', 'py', 'p']],
  ['paddingRight', ['pr', 'px', 'p']],
  ['paddingBottom', ['pb', 'py', 'p']],
  ['paddingLeft', ['pl', 'px', 'p']],
  ['marginTop', ['mt', 'my', 'm']],
  ['marginRight', ['mr', 'mx', 'm']],
  ['marginBottom', ['mb', 'my', 'm']],
  ['marginLeft', ['ml', 'mx', 'm']],
];

function spacingLayout(props: BoxBaseProps, theme: UiTheme): BoxLayout {
  const layout: Partial<Record<SpacingKey, number | 'auto'>> = {};
  for (const [key, sources] of SIDES) {
    const units = sources.map((source) => props[source]).find((value) => value !== undefined);
    if (typeof units === 'number') layout[key] = theme.spacing(units);
    // `auto` is a margin's only: padding props are numbers by type.
    else if (units === 'auto') layout[key] = 'auto';
  }
  return layout as BoxLayout;
}

const GAP_KEYS = ['gap', 'rowGap', 'columnGap'] as const;

/** The gaps, in spacing units: a flex container's and a grid's alike. */
function gapLayout(props: BoxBaseProps, theme: UiTheme): BoxLayout {
  const layout: BoxLayout = {};
  for (const key of GAP_KEYS) {
    const units = props[key];
    if (units !== undefined) layout[key] = theme.spacing(units);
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
  if (props.align !== undefined) layout.alignItems = ALIGN[props.align];
  if (props.justify !== undefined) layout.justifyContent = JUSTIFY[props.justify];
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
  const self: BoxLayout = props.alignSelf === undefined ? {} : { alignSelf: ALIGN[props.alignSelf] };
  if (props.grow === undefined && props.shrink === undefined && props.basis === undefined) {
    return props.flex === undefined ? self : { ...self, flex: props.flex };
  }
  return { ...self, flexGrow: props.grow ?? 0, flexShrink: props.shrink ?? 1, flexBasis: props.basis ?? 'auto' };
}

const SIZE_KEYS = ['width', 'height', 'minHeight', 'minWidth', 'maxWidth'] as const;

const BORDER_SIDE_WIDTH = {
  top: 'borderTopWidth',
  right: 'borderRightWidth',
  bottom: 'borderBottomWidth',
  left: 'borderLeftWidth',
} as const satisfies Record<BoxBorderSide, keyof BoxLayout>;

/** A border or ring colour: the divider, the body ink, none (`transparent`), or a palette slot's step (`main` unless named). */
function borderColorOf(theme: UiTheme, color: BoxBorderColor, step: BoxBorderStep = 'main'): string {
  if (color === 'divider') return theme.palette.divider;
  if (color === 'field') return paperEdge(theme, theme.contrast.nonText);
  if (color === 'transparent') return 'transparent';
  return color === 'text' ? theme.palette.text.primary : theme.palette[color][step];
}

function borderLayout(props: BoxBaseProps, theme: UiTheme): BoxLayout {
  if (!props.bordered) return {};
  // `borderStyle` spelled out: CSS defaults it to `none`, under which a
  // border-width computes to 0 and nothing paints. React Native's default is
  // `solid`, which is how a box can pass natively and vanish on the web.
  // One edge zeroes the other three first: a solid style with no width
  // draws CSS's `medium` (3px) on every side.
  const width = props.borderWidth ?? 1;
  const layout: BoxLayout = {
    borderWidth: props.bordered === true ? width : 0,
    borderStyle: props.borderStyle ?? 'solid',
    borderColor: borderColorOf(theme, props.borderColor ?? 'divider', props.borderStep),
  };
  if (props.bordered !== true) layout[BORDER_SIDE_WIDTH[props.bordered]] = width;
  return layout;
}

/** A ring outside the box ({@link BoxRing}): `primary` unless it names a colour, touching the border unless offset. */
export function ringLayout(ring: BoxRing, theme: UiTheme): BoxLayout {
  return {
    outlineWidth: ring.width,
    outlineStyle: 'solid',
    outlineColor: borderColorOf(theme, ring.color ?? 'primary'),
    outlineOffset: ring.offset ?? 0,
  };
}

function layerOf(theme: UiTheme, layer: BoxLayer): number {
  if (typeof layer === 'number') return layer;
  return layer === 'stackedOverlay' ? theme.zIndex.modal + STACKED_OVERLAY_HEADROOM : theme.zIndex[layer];
}

const OFFSET_KEYS = ['top', 'right', 'bottom', 'left'] as const;

/** Where the box sits and what it clips: position, offsets (a side over `inset`), layer, overflow. */
function placementLayout(props: BoxBaseProps, theme: UiTheme): BoxLayout {
  const layout: BoxLayout = {};
  if (props.position !== undefined) layout.position = props.position;
  for (const side of OFFSET_KEYS) {
    const offset = props[side] ?? props.inset;
    if (offset !== undefined) layout[side] = offset;
  }
  if (props.zIndex !== undefined) layout.zIndex = layerOf(theme, props.zIndex);
  if (props.aspectRatio !== undefined) layout.aspectRatio = props.aspectRatio;
  return { ...layout, ...clipLayout(props), ...pointerLayout(props, theme), ...lookLayout(props) };
}

/** How see-through the box is and how large it is drawn: `opacity` within 0-1, a finite `scale` above 0, and its origin. */
function lookLayout({ opacity, grayscale, scale, transformOrigin }: BoxBaseProps): BoxLayout {
  return {
    ...(opacity === undefined || Number.isNaN(opacity) ? {} : { opacity: Math.min(1, Math.max(0, opacity)) }),
    ...(grayscale ? { filter: 'grayscale(1)' } : {}),
    ...(scale === undefined || !Number.isFinite(scale) || scale <= 0 ? {} : { scale }),
    ...(transformOrigin === undefined ? {} : { transformOrigin }),
  };
}

/** What the box clips: both axes, or one. */
function clipLayout({ overflow, overflowX, overflowY }: BoxBaseProps): BoxLayout {
  return {
    ...(overflow === undefined ? {} : { overflow }),
    ...(overflowX === undefined ? {} : { overflowX }),
    ...(overflowY === undefined ? {} : { overflowY }),
  };
}

/** How the box answers a pointer and shows it is chosen: the cursor, and the ring outside it. */
function pointerLayout({ cursor, outline }: BoxBaseProps, theme: UiTheme): BoxLayout {
  return { ...(cursor === undefined ? {} : { cursor }), ...(outline === undefined ? {} : ringLayout(outline, theme)) };
}

/** A px corner or a step of the scale. A {@link BoxCorner} spelling is not one: each renderer writes it (`box-corner.ts`). */
const radiusPx = (radius: BoxBaseProps['radius'], theme: UiTheme): number | undefined =>
  typeof radius === 'number' || radius === undefined ? radius : theme.radius[radius];

function surfaceLayout(props: BoxBaseProps, theme: UiTheme): BoxLayout {
  const layout: BoxLayout = flexItemLayout(props);
  if (props.bg !== undefined) layout.backgroundColor = background(theme, props.bg);
  if (props.tint !== undefined) layout.backgroundColor = washOf(theme, props.tint);
  const radius = radiusPx(props.radius, theme);
  if (radius !== undefined) layout.borderRadius = radius;
  Object.assign(layout, borderLayout(props, theme));
  // Design px on both sides: `Box.tsx` writes them through `rem`, native reads them as dp.
  for (const key of SIZE_KEYS) {
    const size = props[key];
    if (size !== undefined) Object.assign(layout, { [key]: size });
  }
  if (props.area !== undefined) layout.gridArea = props.area;
  return { ...layout, ...placementLayout(props, theme) };
}

/** The style for a box's neutral props. Unset props produce no key at all. */
export function resolveBoxLayout(props: BoxBaseProps, theme: UiTheme): BoxLayout {
  return { ...spacingLayout(props, theme), ...flexLayout(props, theme), ...surfaceLayout(props, theme) };
}

/** What native's `View` style takes of a resolved layout: a box's own keys, never the web's, each `px(N)` its number. */
export interface NativeBoxLayout extends WithoutPx<Omit<BoxLayout, 'gridArea' | 'overflowX' | 'overflowY' | 'cursor' | 'scale' | 'filter' | 'position'>> {
  cursor?: 'pointer' | 'auto';
  maxHeight?: number | `${number}%`;
  position?: 'relative' | 'absolute';
  transform?: [{ scale: number }];
}

const OFFSETS = ['top', 'right', 'bottom', 'left'] as const;

/**
 * The resolved layout as native draws it. `gridArea` names a CSS grid cell,
 * which Yoga has none of; React Native has one `overflow`, so clipping either
 * axis clips both; its pointer has no `default`, which is its `auto`. It has no
 * `sticky`: such a box is drawn in place, so its offsets must not shift it.
 */
export function nativeBoxLayout(layout: BoxLayout): NativeBoxLayout {
  // `filter` (`grayscale`) has no React Native style: dropped, the box drawn as it is.
  const { gridArea: _gridArea, filter: _filter, overflowX, overflowY, cursor, scale, position, ...rest } = layout;
  const native = writePx(rest, (px) => px) as NativeBoxLayout;
  if (position === 'sticky') OFFSETS.forEach((side) => delete native[side]);
  else if (position !== undefined) native.position = position;
  if (scale !== undefined) native.transform = [{ scale }];
  if (overflowX !== undefined || overflowY !== undefined) native.overflow = 'hidden';
  if (cursor !== undefined) native.cursor = cursor === 'default' ? 'auto' : cursor;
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
