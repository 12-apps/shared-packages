import type React from 'react';

import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import type { BoxPx } from '../../layout/Box/box-px';

/** The contract both renderers honour; see `Button.base.ts` for why it is its own file. */
/**
 * `overline` is a section's title over a group of fields: the caption's size,
 * set in capitals and tracked out ({@link OVERLINE_LETTER_SPACING_EM}), semibold
 * by default and never faded, since a title is read before what it names.
 *
 * `figure` is the one number a tile exists for (a count, a total): 28px, bold,
 * on a tight line, at its default size and weight; an explicit `size`,
 * `weight` or `lineHeight` wins.
 */
export type TextVariant = 'body' | 'heading' | 'caption' | 'overline' | 'figure' | 'code';
/** The font a `Text` is set in instead of the theme's: `mono` is one width for every character. */
export type TextFamily = 'mono';
/** `extrabold` (800) and `black` (900) are for a number read from across a room: a TV's count, a kitchen screen's title. */
export type TextWeight = 'light' | 'normal' | 'medium' | 'semibold' | 'bold' | 'extrabold' | 'black';

/**
 * A step of the type scale, or a size in design px (`88`) for a screen read
 * from afar (a TV, a kitchen screen) where the scale's 20px top is too small.
 * A px size is drawn through `rem` on the web and as dp on native, like the
 * scale's own steps; its line height is {@link TEXT_NUMERIC_LINE_HEIGHT}
 * unless `lineHeight` says otherwise.
 */
export type TextSize = SizeValue | number;

/**
 * A `Text`'s own size: a {@link TextSize}, or `'px(12)'`, which is that very px
 * on the web at any type scale, as a `Box`'s own lengths spell it: for words
 * inside a mark that is itself drawn in px. Native draws the plain number.
 */
export type TextOwnSize = TextSize | BoxPx;

/**
 * A smaller (or larger) size while the text's CONTAINER is narrower than
 * `width` (design px), as `Box`'s `below` reads it: `container` names the
 * ancestor `Box` (its `container` prop); unset, the nearest one answers.
 */
export interface TextBelow {
  width: number;
  container?: string;
  /** The size drawn under the width, with that size's own line height. */
  size: TextSize;
}

/**
 * Which step of `color` the text draws (see `Text.ink.ts`). Every step is held
 * at the contrast the theme declares (`theme.contrast.text`, 4.5 when it states
 * none) on the grounds named here: a colour that reads there is drawn as the
 * theme states it, any other takes the nearest shade that does.
 *
 * - `main`: the colour itself, on the page, the paper, and the raised and
 *   sunken surfaces the theme states.
 * - `onTint`: the step that reads on a `Box` tinted with that colour (a role's
 *   dark step by day and light step by night; the muted ink raised toward the
 *   body ink), at any wash up to 18%.
 * - `light` / `dark`: that step of a role in BOTH modes (`warning.dark` by day
 *   and by night), as `Box`'s `borderStep` draws a border; the text inks
 *   (`neutral`, `secondary`) have no steps and draw as `main`.
 * - `deep`: the role's own `main` with 22% black mixed in, in both modes: a
 *   step of the same colour for words, between `main` and a `dark` that goes
 *   further. The text inks have no steps and draw as `main`.
 * - `disabled`: the theme's ink for the words of a control that is off,
 *   whatever the colour, as the theme types it. It SKIPS the contrast rule
 *   above, as WCAG lets a control nobody can use: only for that control's own
 *   words, never to fade a text that is there to be read.
 * - `darkAsTyped`: `dark` exactly as the theme types it. It SKIPS the contrast
 *   rule above: use it only for a colour already on a screen that must not
 *   change, never in a new one. The text inks draw as `main`, held.
 * - `onFillAsTyped`: `onFill`, the role's `contrastText`, as the theme types it:
 *   the ink an `Icon` with `ink="onFill"` draws beside it. It skips the rule as
 *   `darkAsTyped` does, and with the same warning.
 * - `onWhite`: on a ground that is white by night too (a `Box` with
 *   `bg="white"`): the role's `main` by day and that colour toward black by
 *   night, and for the text inks the day's body ink. Drawn as typed.
 * - `deepOnWhite`: `onWhite` from the `deep` step, for a number in the colour of
 *   a `Box` with `bgStep="deep"`.
 * - `inverse` / `inverseDefault`: the page's own colours whatever `color` says,
 *   for text on an ink ground (a `Box` with `bg="inverse"`): `inverse` the
 *   surface (`background.paper`), `inverseDefault` the page ground
 *   (`background.default`), for a host whose two differ.
 * - `onFill`: the role's `contrastText`, for text on a `Box` filled with that
 *   colour (`bg="primary"`): the ink the theme solves to read on the role's
 *   `main` whatever the brand colour (dark on a yellow, white on a navy). The
 *   text inks (`neutral`, `secondary`) have no fill and draw as `main`. With no
 *   filled `Box` around, it is calculated on the page, as any other ink.
 * - `onPage`: the role's `main` on the page and the surfaces, by the name that
 *   says so: an active label or a link in a brand colour that must read as text.
 *   It keeps to the page inside a filled `Box` too, whose dialogs stand on it.
 * - `onWash`: `onPage` that also holds on the surfaces a pressable row is
 *   drawn on: the raised paper of a popover or panel, and the theme's hover
 *   and selected washes and a neutral button's pressed wash laid over each
 *   ground. Use it for a brand label on a row that is selected or pressed (a
 *   checked chip, a pressed action).
 * - `onSolid`: the ink on a `Box` with `bgStep="solid"`, the pair a native
 *   solid `Button` draws at rest: a brand's colour as typed, under the ink that
 *   reads on it, or a signal's stepped to hold the role's own ink, where
 *   `onFill` on `main` may have to draw the other one. Inside a filled `Box`
 *   both read the fill it paints, so naming the other one still holds.
 *
 *   The text inks (`neutral`, `secondary`) draw as `main` for both.
 */
export type TextInk = 'main' | 'onTint' | 'light' | 'dark' | 'deep' | 'disabled' | 'darkAsTyped' | 'onFillAsTyped' | 'onWhite' | 'deepOnWhite' | 'inverse' | 'inverseDefault' | 'onFill' | 'onPage' | 'onWash' | 'onSolid';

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
  size?: TextOwnSize;
  /**
   * Another `size` while a container is narrower than a width (see
   * {@link TextBelow}): a line that shrinks with the narrow card it sits in.
   * The web writes one container query; native reads the container box's
   * measured width. Under the width exactly, the size is kept; with no
   * container around the text, nothing changes.
   */
  below?: TextBelow;
  weight?: TextWeight;
  /**
   * `'mono'` sets the text in a monospace font, for a code read aloud or typed
   * character by character. Only the family changes: the size, weight, line
   * height, tracking and colour stay the variant's or the props', and the
   * `code` variant's ground, border and padding are not added. The web draws
   * CSS `monospace`; native the theme's `monospaceFontFamily`, else the
   * platform's own (`Menlo` on iOS).
   */
  family?: TextFamily;
  /**
   * The line height as a ratio of the size (`1.05` for a big count, `1.25`
   * for a line under it). Replaces the size step's own ratio; native
   * multiplies it out, since React Native's `lineHeight` is absolute.
   */
  lineHeight?: number;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  /**
   * Whether a `caption` draws its ink quieter (the default): the ink itself,
   * never the element's opacity, and only as far as the theme's contrast
   * allows. `false` keeps the caption's size, line height and tracking at its
   * colour's full ink (FUT-6688, FUT-7650).
   * Other variants never fade.
   */
  fade?: boolean;
  /**
   * `'none'` lets every change of the text land at once: a colour that turns
   * with the header behind it, a size that steps at a width. Unset, the web
   * fades a change over 0.2s, as it always did. React Native fades nothing,
   * so there it is accepted and changes nothing.
   */
  transition?: 'none';
  /** The step of `color` to draw (see {@link TextInk}). Defaults to `main`. */
  ink?: TextInk;
  /**
   * Keep the text on one line: `white-space: nowrap` on the web, one line
   * (`numberOfLines={1}`) on native. For a pill or a count beside a title.
   * A line longer than its box runs past it on the web; native clips it.
   */
  noWrap?: boolean;
  /**
   * Let a word wider than its box break at any character instead of spilling
   * out or widening the box: `overflow-wrap: anywhere` on the web, so it also
   * lowers the box's min-content width (a flex child with a long unbroken
   * name stops pushing its row wider). A name, an address or a link a user
   * typed. React Native already breaks a word that does not fit, so there it
   * is accepted and changes nothing.
   *
   * `'break-word'` breaks a word only when it is wider than a whole line, and
   * keeps the longest word in the box's min-content width
   * (`overflow-wrap: break-word`): a layout sized from its content still knows
   * how wide that word is, as a `Box` with `basis="min-content"` does. The same
   * on native, where both values change nothing.
   *
   * `false` keeps the words whole inside a box that breaks them, and anywhere
   * else writes nothing.
   */
  wrapAnywhere?: boolean | 'break-word';
  /**
   * Keep the text's own line breaks and indentation, and still wrap a long
   * line: `white-space: pre-wrap` on the web, for a payload, an address or a
   * note as it was typed. React Native always keeps both, so there it changes
   * nothing. `noWrap` and `truncate` (one line) win over it.
   */
  preserveLines?: boolean;
  /**
   * Keep the text on one line and end it with an ellipsis where its box
   * ends: `white-space: nowrap` with `text-overflow: ellipsis` on a block of
   * its own on the web (a flex child also needs `minWidth={0}` on its box to
   * shrink), `numberOfLines={1}` with a tail ellipsis on native. A subtitle
   * that gives way to the controls beside it.
   */
  truncate?: boolean;
  /**
   * Keep the text whole on one line, at its own size where that fits and only
   * as much smaller as the line needs where it does not: no cut, no ellipsis.
   * For the one figure a card leads with. The web measures the line before it
   * paints, on a block of its own (a flex child also needs `minWidth={0}` on
   * its box to shrink), and draws every change at once, as `transition="none"`;
   * native shrinks the font itself (`adjustsFontSizeToFit`). `noWrap`,
   * `wrapAnywhere`, `preserveLines`, `truncate`, `lines` and `balance` say
   * nothing beside it.
   */
  fitLine?: boolean;
  /**
   * Show at most this many lines and end the last with an ellipsis: a line
   * clamp on the web (`-webkit-line-clamp`, on a block of its own),
   * `numberOfLines` with a tail ellipsis on native. A whole number from 1;
   * any other value clamps nothing. `truncate` wins (one line).
   */
  lines?: number;
  /**
   * Where each line sits across the text's box: `textAlign` on the web, the
   * style's `textAlign` on native. Unset inherits on the web and is the
   * platform's natural alignment on native — both the start side. Set, the web
   * Text is a block of its own (alignment needs a line box the default
   * `<span>` does not have), which the native Text already is.
   */
  align?: TextAlign;
  /**
   * Even out the lines of a wrapping text, so the last one is not left with a
   * lone word: `text-wrap: balance` on a block of its own on the web, since a
   * browser balances only a block container and the default `<span>` is not
   * one. A one-line text (`noWrap`, `truncate`) has nothing to balance and
   * stays one line. A no-op on native, where React Native has no equivalent.
   */
  balance?: boolean;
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
