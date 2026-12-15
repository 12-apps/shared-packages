import type React from 'react';

import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';

/** The contract both renderers honour; see `Button.base.ts` for why it is its own file. */
export type TextVariant = 'body' | 'heading' | 'caption' | 'code';
export type TextWeight = 'light' | 'normal' | 'medium' | 'semibold' | 'bold';

/**
 * Where a line of text sits across its box. The same words `Box` uses for
 * `align` and `justify`: `start` and `end` rather than `left` and `right`, so
 * the value says the reading direction's side, not a physical one.
 */
export type TextAlign = 'start' | 'center' | 'end';

/** The runtime list, for story controls; see `SIZE_VALUES` for why it sits beside the union. */
export const TEXT_ALIGN_VALUES = ['start', 'center', 'end'] as const satisfies readonly TextAlign[];

/**
 * The contract both renderers honour. Nothing here names a DOM or a React
 * Native type: the web adds `HTMLAttributes` and `as` below, the native side
 * adds `TextProps` from react-native in `Text.types.native.ts`.
 */
export interface TextBaseProps {
  variant?: TextVariant;
  color?: ColorValue;
  size?: SizeValue;
  weight?: TextWeight;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  /**
   * Whether a `caption` fades its ink (opacity 0.8, the default). `false`
   * keeps the caption's size, line height and tracking at its colour's full
   * ink: a secondary caption faded falls under AA on a card (FUT-6688).
   * Other variants never fade.
   */
  fade?: boolean;
  /**
   * Where each line sits across the text's box: `textAlign` on the web, the
   * style's `textAlign` on native. Unset inherits on the web and is the
   * platform's natural alignment on native — both the start side. Set, the web
   * Text is a block of its own (alignment needs a line box the default
   * `<span>` does not have), which the native Text already is.
   */
  align?: TextAlign;
  /**
   * Keep the text on one line. The web sets `white-space: nowrap`, so a line
   * longer than its box runs past it; native has no such style and draws the
   * line with `numberOfLines={1}`, clipped to the box.
   */
  noWrap?: boolean;
  /** Draw every digit the same width, so a code or a count does not jitter as it changes. */
  tabularNums?: boolean;
  /**
   * Letter spacing in em of the text's own size (`0.08` spreads a code's
   * digits). Replaces the variant's own tracking (a heading's, a caption's).
   */
  tracking?: number;
  children: React.ReactNode;
  testID?: string;
  dataTestId?: string;
}
