/** How a scrolling box's `style` padding and its `p` props share the content container. */
import { StyleSheet, type ViewStyle } from 'react-native';

import type { NativeBoxLayout } from './box-layout';
import type { BoxProps } from './Box.types.native';

/**
 * A scrolling box's `style`, its padding apart: padding arranges the content,
 * as the `p` props do, so the scroller fills the box and clips at its border,
 * as the web's `overflow: auto` does, and never cuts the padded content.
 *
 * A percentage is a share of the parent's width, which inside the box would be
 * the box's own. So when one side is a string, all the padding stays on the box
 * and the scroller, no longer at the border, is not `atBorder`.
 */
export function splitStylePadding(style: BoxProps['style']): { around: ViewStyle; padding: ViewStyle; atBorder: boolean } {
  const flat: Record<string, unknown> = { ...StyleSheet.flatten(style) };
  const isPadding = ([key]: [string, unknown]) => key.startsWith('padding');
  const entries = Object.entries(flat);
  const padding = entries.filter(isPadding);
  if (padding.some(([, value]) => typeof value === 'string')) return { around: flat, padding: {}, atBorder: false };
  const around = entries.filter((entry) => !isPadding(entry));
  // An unset key must not reach the content, where it would erase a `p` prop's padding.
  const set = padding.filter(([, value]) => value !== undefined && value !== null);
  return { around: Object.fromEntries(around), padding: Object.fromEntries(set), atBorder: true };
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
 * A logical key names no fixed side, so the props' left and right are renamed
 * to start and end, as React Native's own right-to-left swap reads them, and
 * the `style`'s key then sets the same edge in either direction.
 */
export function yieldToStylePadding<L extends NativeBoxLayout>(layout: L, padding: ViewStyle): L {
  const keys = Object.keys(padding);
  const result = { ...layout } as unknown as Record<string, unknown>;
  for (const side of keys.flatMap((key) => PADDING_SIDES[key] ?? [])) delete result[side];
  if (keys.some((key) => LOGICAL_PADDING.includes(key))) {
    const { paddingLeft, paddingRight, ...rest } = result;
    return {
      ...rest,
      ...(paddingLeft === undefined ? {} : { paddingStart: paddingLeft }),
      ...(paddingRight === undefined ? {} : { paddingEnd: paddingRight }),
    } as unknown as L;
  }
  return result as unknown as L;
}
