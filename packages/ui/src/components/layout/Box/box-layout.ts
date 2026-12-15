import {
  BOX_BASE_KEYS,
  type BoxAlign,
  type BoxBaseProps,
  type BoxBorderSide,
  type BoxDimension,
  type BoxJustify,
  type BoxLayer,
  type BoxOffset,
  type BoxTint,
} from './Box.base';
import { alpha } from '../../../tokens/color';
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
  marginTop?: number;
  marginRight?: number;
  marginBottom?: number;
  marginLeft?: number;
  backgroundColor?: string;
  borderRadius?: number;
  borderWidth?: number;
  borderTopWidth?: number;
  borderRightWidth?: number;
  borderBottomWidth?: number;
  borderLeftWidth?: number;
  borderStyle?: 'solid';
  borderColor?: string;
  width?: BoxDimension;
  height?: BoxDimension;
  minHeight?: BoxDimension;
  minWidth?: BoxDimension;
  maxWidth?: BoxDimension;
  aspectRatio?: number;
  overflow?: 'hidden';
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

/** The background slot each surface paints; the web Box paints `raised`/`sunken` from the host's surfaces instead. */
const SURFACE_SLOT = { default: 'default', paper: 'paper', raised: 'paper', sunken: 'default' } as const;

const isSurface = (bg: string): bg is keyof typeof SURFACE_SLOT => bg in SURFACE_SLOT;

function background(theme: UiTheme, bg: NonNullable<BoxBaseProps['bg']>): string {
  if (bg === 'transparent') return 'transparent';
  if (isSurface(bg)) return theme.palette.background[SURFACE_SLOT[bg]];
  return theme.palette[bg].main;
}

/** The wash's colour at its alpha: `alpha` from the tokens, the same string on both renderers. */
function tintOf(theme: UiTheme, tint: BoxTint): string {
  return alpha(tint.color === 'text' ? theme.palette.text.primary : theme.palette[tint.color].main, tint.alpha);
}

type SpacingKey = keyof Pick<
  BoxLayout,
  | 'paddingTop' | 'paddingRight' | 'paddingBottom' | 'paddingLeft'
  | 'marginTop' | 'marginRight' | 'marginBottom' | 'marginLeft'
>;

/**
 * Each side reads the most specific prop that is set: the side, then its axis,
 * then the shorthand — the precedence MUI's `Box` gives `pt`/`py`/`p`.
 */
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
  const layout: BoxLayout = {};
  for (const [key, sources] of SIDES) {
    const units = sources.map((source) => props[source]).find((value) => value !== undefined);
    if (typeof units === 'number') layout[key] = theme.spacing(units);
  }
  return layout;
}

/** A flex container whenever any flex prop is set; a plain box otherwise. */
function flexLayout(props: BoxBaseProps, theme: UiTheme): BoxLayout {
  const layout: BoxLayout = {};
  const isFlex =
    [props.direction, props.align, props.justify, props.gap, props.rowGap, props.columnGap].some((value) => value !== undefined) ||
    props.wrap === true;
  if (!isFlex) return layout;

  layout.display = 'flex';
  layout.flexDirection = props.direction ?? 'column';
  if (props.gap !== undefined) layout.gap = theme.spacing(props.gap);
  if (props.rowGap !== undefined) layout.rowGap = theme.spacing(props.rowGap);
  if (props.columnGap !== undefined) layout.columnGap = theme.spacing(props.columnGap);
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
  if (props.grow === undefined && props.shrink === undefined && props.basis === undefined) {
    return props.flex === undefined ? {} : { flex: props.flex };
  }
  return { flexGrow: props.grow ?? 0, flexShrink: props.shrink ?? 1, flexBasis: props.basis ?? 'auto' };
}

const SIZE_KEYS = ['width', 'height', 'minHeight', 'minWidth', 'maxWidth'] as const;

const BORDER_SIDE_WIDTH = {
  top: 'borderTopWidth',
  right: 'borderRightWidth',
  bottom: 'borderBottomWidth',
  left: 'borderLeftWidth',
} as const satisfies Record<BoxBorderSide, keyof BoxLayout>;

function borderLayout(props: BoxBaseProps, theme: UiTheme): BoxLayout {
  if (!props.bordered) return {};
  // `borderStyle` spelled out: CSS defaults it to `none`, under which a
  // border-width computes to 0 and nothing paints. React Native's default is
  // `solid`, which is how a box can pass natively and vanish on the web.
  // One edge zeroes the other three first: a solid style with no width
  // draws CSS's `medium` (3px) on every side.
  const color = props.borderColor ?? 'divider';
  const layout: BoxLayout = {
    borderWidth: props.bordered === true ? 1 : 0,
    borderStyle: 'solid',
    borderColor: color === 'divider' ? theme.palette.divider : theme.palette[color].main,
  };
  if (props.bordered !== true) layout[BORDER_SIDE_WIDTH[props.bordered]] = 1;
  return layout;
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
  if (props.overflow !== undefined) layout.overflow = props.overflow;
  if (props.aspectRatio !== undefined) layout.aspectRatio = props.aspectRatio;
  return layout;
}

function surfaceLayout(props: BoxBaseProps, theme: UiTheme): BoxLayout {
  const layout: BoxLayout = flexItemLayout(props);
  if (props.bg !== undefined) layout.backgroundColor = background(theme, props.bg);
  if (props.tint !== undefined) layout.backgroundColor = tintOf(theme, props.tint);
  if (props.radius !== undefined) {
    layout.borderRadius = typeof props.radius === 'number' ? props.radius : theme.radius[props.radius];
  }
  Object.assign(layout, borderLayout(props, theme));
  // Design px on both sides: `Box.tsx` writes them through `rem`, native reads them as dp.
  for (const key of SIZE_KEYS) {
    const size = props[key];
    if (size !== undefined) layout[key] = size;
  }
  if (props.area !== undefined) layout.gridArea = props.area;
  return { ...layout, ...placementLayout(props, theme) };
}

/** The style for a box's neutral props. Unset props produce no key at all. */
export function resolveBoxLayout(props: BoxBaseProps, theme: UiTheme): BoxLayout {
  return { ...spacingLayout(props, theme), ...flexLayout(props, theme), ...surfaceLayout(props, theme) };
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
export function splitScrollLayout(layout: BoxLayout): { box: BoxLayout; content: BoxLayout } {
  const box: Record<string, unknown> = {};
  const content: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(layout)) {
    (CONTENT_KEYS.has(key as keyof BoxLayout) ? content : box)[key] = value;
  }
  return { box: box as BoxLayout, content: content as BoxLayout };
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
