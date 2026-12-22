/** How a scrolling box's `style` padding and its `p` props share the content container. */
import { I18nManager, Platform, StyleSheet, type ViewStyle } from 'react-native';

import type { NativeBoxLayout } from './box-layout';
import type { BoxProps } from './Box.types.native';

const isPadding = ([key]: [string, unknown]) => key.startsWith('padding');

/** Whether a browser takes this string as a padding: it discards `auto` and a bare `16`. */
const isCssLength = (value: string) => value.includes('(') || value.trim().split(/\s+/u).every((part) => /^(0|\+?(\d*\.)?\d+(%|[a-z]+))$/iu.test(part));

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
  // An unset key must not reach a node or a width, where it would erase a `p` prop's padding.
  const set = entries.filter(isPadding).filter(([, value]) => value !== undefined && value !== null);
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

/** The names a `style`'s start and end go by, the one a device lets win first. */
const STARTS = ['paddingInlineStart', 'paddingStart'];
const ENDS = ['paddingInlineEnd', 'paddingEnd'];

/**
 * A number the `style` gives under the first of these names, as the content
 * draws it: react-native-web lets a `padding` written after a side's key take
 * the side back, unless that key is `paddingInline`.
 */
function drawnValue(style: Record<string, unknown>, names: string[]): number | undefined {
  const name = names.find((key) => typeof style[key] === 'number');
  if (name === undefined) return undefined;
  const order = Object.keys(style);
  const retaken = Platform.OS === 'web' && name !== 'paddingInline' && typeof style.padding === 'number' && order.indexOf('padding') > order.indexOf(name);
  return style[retaken ? 'padding' : name] as number;
}

/** Puts the `style`'s start or end on the physical `side` it lands on. */
function settleSide(drawn: Record<string, unknown>, style: Record<string, unknown>, padding: Record<string, unknown>, side: string, names: string[], logicalWins: boolean): void {
  // Under a percentage the box keeps the string, and the content draws its 0.
  const value = drawnValue(style, names) ?? drawnValue(padding, names);
  const physical = typeof style[side] === 'number';
  if (value === undefined && !physical) return;
  if (value !== undefined && (!physical || logicalWins)) drawn[side] = value;
  // The side is settled: a start or end left here would be read as the other one.
  names.forEach((name) => delete drawn[name]);
}

/**
 * What a scrolling box's content draws across, for `contentWidth`: the yield,
 * then the `style`, whose start or end is put on the physical side it lands on,
 * where it also takes over a `pl` or `pr` the yield left.
 */
export function drawnPadding<L extends NativeBoxLayout>(layout: L, padding: ViewStyle, around: ViewStyle): ViewStyle {
  const style: Record<string, unknown> = { ...padding, ...around };
  const drawn: Record<string, unknown> = { ...yieldToStylePadding(layout, padding), ...style };
  const horizontal = drawnValue(style, ['paddingInline']);
  if (horizontal !== undefined) drawn.paddingHorizontal = horizontal;
  // With React Native's swap, left and right name the start and end too.
  const mirrored = I18nManager.isRTL && !I18nManager.doLeftAndRightSwapInRTL;
  const [start, end] = mirrored ? ['paddingRight', 'paddingLeft'] : ['paddingLeft', 'paddingRight'];
  // Without the swap, a device draws the start or end over the physical side it shares.
  const logicalWins = Platform.OS !== 'web' && !I18nManager.doLeftAndRightSwapInRTL;
  settleSide(drawn, style, padding as Record<string, unknown>, start, STARTS, logicalWins);
  settleSide(drawn, style, padding as Record<string, unknown>, end, ENDS, logicalWins);
  return drawn as ViewStyle;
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
