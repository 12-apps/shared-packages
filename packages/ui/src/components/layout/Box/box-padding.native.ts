/** How a scrolling box's `style` padding and its `p` props share the content container. */
import { I18nManager, StyleSheet, type ViewStyle } from 'react-native';

import type { NativeBoxLayout } from './box-layout';
import type { BoxProps } from './Box.types.native';

const isPadding = ([key]: [string, unknown]) => key.startsWith('padding');

/** An unset key, or a number that is not a finite zero or more, which a browser discards. */
const isSet = ([, value]: [string, unknown]) => value !== undefined && value !== null && !(typeof value === 'number' && !(Number.isFinite(value) && value >= 0));

/** One length, percentage or zero, or one function such as `calc()`: never two values. */
const ONE_LENGTH = /^([+-]?(0+|0*\.0+)|\+?(\d*\.)?\d+(e[+-]?\d+)?(%|[a-z]+))$/iu;
const ONE_FUNCTION = /^[a-z-]+\(((?!\)\s).)*\)$/iu;

type Browser = { CSS?: { supports?: (property: string, value: string) => boolean } };

/**
 * Whether a browser draws this string as a padding: it discards `auto`, a bare
 * `16` and, in react-native-web, two values. The browser is asked, by a side's
 * own property, which takes one value; where there is none to ask (a device),
 * the string's shape answers.
 */
function isCssLength(value: string): boolean {
  const { CSS: css } = globalThis as Browser;
  if (css?.supports) return css.supports('padding-left', value);
  const one = value.trim();
  return ONE_LENGTH.test(one) || ONE_FUNCTION.test(one);
}

/**
 * A scrolling box's `style`, its padding apart: padding arranges the content,
 * as the `p` props do, so the scroller fills the box and clips at its border,
 * as the web's `overflow: auto` does, and never cuts the padded content.
 *
 * A percentage is a share of the parent's width, which inside the box would be
 * the box's own. So when one side is a length string, all the padding stays on
 * the box and the scroller, no longer at the border, is not `atBorder`. The
 * content then takes a 0 under each of the `style`'s keys, so the `p` props give
 * way there too. A string no browser draws as a padding stays on the box as
 * well, and takes nothing from the `p` props.
 */
export function splitStylePadding(style: BoxProps['style']): { around: ViewStyle; padding: ViewStyle; atBorder: boolean } {
  const flat: Record<string, unknown> = { ...StyleSheet.flatten(style) };
  const entries = Object.entries(flat);
  const others = entries.filter((entry) => !isPadding(entry));
  // A key that is not set must not reach a node or a width, where it would erase a `p` prop's padding.
  const set = entries.filter(isPadding).filter(isSet);
  const undrawn = set.filter(([, value]) => typeof value === 'string' && !isCssLength(value));
  const drawn = set.filter((entry) => !undrawn.includes(entry));
  if (drawn.some(([, value]) => typeof value === 'string')) {
    const zeros = Object.fromEntries(drawn.map(([key]) => [key, 0]));
    return { around: Object.fromEntries([...others, ...set]), padding: zeros, atBorder: false };
  }
  // A device reads a bare `16` as 16, away from the border.
  const atBorder = !undrawn.some(([, value]) => Number(value) > 0);
  return { around: Object.fromEntries([...others, ...undrawn]), padding: Object.fromEntries(drawn), atBorder };
}

const ACROSS = ['paddingLeft', 'paddingRight'] as const;
const DOWN = ['paddingTop', 'paddingBottom'] as const;

/** The physical sides a padding key of a `style` sets, whichever way the text runs. */
const PADDING_SIDES: Record<string, ReadonlyArray<(typeof ACROSS)[number] | (typeof DOWN)[number]>> = {
  padding: [...ACROSS, ...DOWN],
  paddingHorizontal: ACROSS,
  paddingInline: ACROSS,
  paddingVertical: DOWN,
  paddingBlock: DOWN,
  paddingTop: ['paddingTop'],
  paddingBlockStart: ['paddingTop'],
  paddingBottom: ['paddingBottom'],
  paddingBlockEnd: ['paddingBottom'],
  paddingLeft: ['paddingLeft'],
  paddingRight: ['paddingRight'],
};

/** The keys of a side whose place depends on the direction. */
const LOGICAL_PADDING = ['paddingStart', 'paddingEnd', 'paddingInlineStart', 'paddingInlineEnd'];

/**
 * The `p` props' padding, less what a `style`'s padding sets, so the `style`
 * wins as on the web. On the content container both are one node, where Yoga
 * lets a longhand beat the `style`'s shorthand, so the longhand goes. The
 * `style`'s own keys are never rewritten: Yoga keeps their order.
 *
 * A logical key names no fixed side. Yoga reads start and end over left, right
 * and `paddingHorizontal`, so equal left and right go back as the last, which
 * every `style` key beats. Unequal ones are renamed to start and end only where
 * React Native's right-to-left swap would read them so; without the swap they
 * stay on the sides `pl` and `pr` name.
 */
export function yieldToStylePadding<L extends NativeBoxLayout>(layout: L, padding: ViewStyle): L {
  const keys = Object.keys(padding);
  const result = { ...layout } as unknown as Record<string, unknown>;
  for (const side of keys.flatMap((key) => PADDING_SIDES[key] ?? [])) delete result[side];
  if (!keys.some((key) => LOGICAL_PADDING.includes(key))) return result as unknown as L;
  const { paddingLeft, paddingRight, ...rest } = result;
  if (paddingLeft !== undefined && paddingLeft === paddingRight) return { ...rest, paddingHorizontal: paddingLeft } as unknown as L;
  if (!I18nManager.doLeftAndRightSwapInRTL) return result as unknown as L;
  return {
    ...rest,
    ...(paddingLeft === undefined ? {} : { paddingStart: paddingLeft }),
    ...(paddingRight === undefined ? {} : { paddingEnd: paddingRight }),
  } as unknown as L;
}

/**
 * The content container's `p` side of that yield: the layout inline, as ever,
 * and its padding alone as a registered style. In react-native-web a physical
 * side beats a logical one within one inline style, whatever the order, so a
 * `style`'s start or end would lose to `pl` or `pr`. A registered style is a
 * class there, which the `style`'s inline padding beats; in React Native
 * `StyleSheet.create` gives the object back. The other keys stay inline: as
 * classes, `gap` could beat `rowGap` or `columnGap`.
 */
export function yieldingContent<L extends NativeBoxLayout>(layout: L, padding: ViewStyle) {
  const entries = Object.entries(yieldToStylePadding(layout, padding));
  const inline = Object.fromEntries(entries.filter((entry) => !isPadding(entry))) as ViewStyle;
  const classed = Object.fromEntries(entries.filter(isPadding)) as ViewStyle;
  return [inline, StyleSheet.create({ content: classed }).content];
}

/** `contentWidth` reads none of these. */
const INLINE_PADDING = ['paddingInline', 'paddingInlineStart', 'paddingInlineEnd'];
const EDGE_PADDING = ['paddingStart', 'paddingEnd'];

/**
 * The insets a scrolling box draws between its frame and its content, for
 * `contentWidth`: the outer view's border, then the content's padding, the `p`
 * props having given way to the `style`'s. `null` when `contentWidth` cannot
 * count them: a string padding, a `paddingInline…` key, or a start or end
 * beside a `p` left or right, where only the direction says which wins.
 */
export function scrollInsets<B extends object, C extends NativeBoxLayout>(split: { box: B; content: C }, style: BoxProps['style']) {
  const { around, padding } = splitStylePadding(style);
  const flat: Record<string, unknown> = { ...StyleSheet.flatten(style) };
  const set = Object.entries(flat).filter(isPadding).filter(isSet);
  const insets = { ...split.box, ...around, ...yieldToStylePadding(split.content, padding), ...padding } as Record<string, unknown>;
  const edge = set.some(([key]) => EDGE_PADDING.includes(key)) && ACROSS.some((side) => insets[side] !== undefined);
  return edge || set.some(([key, value]) => typeof value === 'string' || INLINE_PADDING.includes(key)) ? null : insets;
}
