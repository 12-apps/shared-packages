/** How a scrolling box's `style` padding and its `p` props share the content container. */
import { I18nManager, StyleSheet, type ViewStyle } from 'react-native';

import type { NativeBoxLayout } from './box-layout';
import type { BoxProps } from './Box.types.native';

/**
 * A scrolling box's `style`, its padding apart: padding arranges the content,
 * as the `p` props do, so the scroller fills the box and clips at its border,
 * as the web's `overflow: auto` does, and never cuts the padded content.
 *
 * A percentage is a share of the parent's width, which inside the box would be
 * the box's own. So when one side is a string, all the padding stays on the box
 * and the scroller, no longer at the border, is not `atBorder`. The content then
 * takes a 0 under each of the `style`'s keys, so the `p` props give way there too.
 */
export function splitStylePadding(style: BoxProps['style']): { around: ViewStyle; padding: ViewStyle; atBorder: boolean } {
  const flat: Record<string, unknown> = { ...StyleSheet.flatten(style) };
  const isPadding = ([key]: [string, unknown]) => key.startsWith('padding');
  const entries = Object.entries(flat);
  const others = entries.filter((entry) => !isPadding(entry));
  // An unset key must not reach a node or a width, where it would erase a `p` prop's padding.
  const set = entries.filter(isPadding).filter(([, value]) => value !== undefined && value !== null);
  if (set.some(([, value]) => typeof value === 'string')) {
    const zeros = Object.fromEntries(set.map(([key]) => [key, 0]));
    return { around: Object.fromEntries([...others, ...set]), padding: zeros, atBorder: false };
  }
  return { around: Object.fromEntries(others), padding: Object.fromEntries(set), atBorder: true };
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
 * The content container's `p` side of that yield, as a registered style. In
 * react-native-web a physical side beats a logical one within one inline style,
 * whatever the order, so a `style`'s start or end would lose to `pl` or `pr`.
 * A registered style is a class there, which the `style`'s inline padding beats;
 * in React Native `StyleSheet.create` gives the object back.
 */
export function yieldingContent<L extends NativeBoxLayout>(layout: L, padding: ViewStyle) {
  return StyleSheet.create({ content: yieldToStylePadding(layout, padding) as ViewStyle }).content;
}
