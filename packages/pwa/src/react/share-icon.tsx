/**
 * iOS's Share glyph, inline — the square with an arrow leaving the top.
 *
 * ## Why an icon and not the word
 *
 * The instruction it replaces said "toque em **Compartilhar**". That asks
 * somebody to translate a word into a control they then have to find, in a
 * toolbar they have never deliberately looked at. Recognition is the cheaper
 * operation: the glyph on screen and the glyph in the browser chrome are the
 * same shape, so there is nothing to translate.
 *
 * Drawn rather than imported, for two reasons that both matter here. The exact
 * SF Symbol is Apple's and not ours to redistribute; and an icon font or sprite
 * would be a network round-trip in a component whose entire job is to be
 * understood in the two seconds somebody looks at it.
 *
 * It takes the colour of the text around it, so it stays legible in both themes
 * without the caller configuring anything.
 */
import { GlyphIcon } from "@12-apps/ui/icons/GlyphIcon";
import type { ComponentProps, JSX } from "react";

export interface ShareIconProps {
  /**
   * A number, or a string of px or rem (`"24px"`, `"1.5rem"`), draws it at that
   * size. Omitted, it follows the text it is written in, at 1.1em; on a device
   * that text is the nearest `@12-apps/ui` `Text`. The type refuses every other
   * unit (`"2em"`): the glyph could not be drawn at that size.
   */
  size?: number | `${number}` | `${number}px` | `${number}rem`;
}

/**
 * The outline of eight strokes 1.8 wide with round ends, FILLED. One path, every
 * part wound the same way: where two parts overlap, a translucent text colour is
 * painted once.
 */
const SHARE_GLYPH = {
  name: "IosShare",
  paths: [
    // the box, from its left lip round to its right one, then the arrow leaving it
    "M8 12.4H5.5a.9.9 0 0 1 0-1.8H8a.9.9 0 0 1 0 1.8ZM6.4 11.5v8a.9.9 0 0 1-1.8 0v-8a.9.9 0 0 1 1.8 0ZM5.5 18.6h13a.9.9 0 0 1 0 1.8h-13a.9.9 0 0 1 0-1.8ZM17.6 19.5v-8a.9.9 0 0 1 1.8 0v8a.9.9 0 0 1-1.8 0ZM18.5 12.4H16a.9.9 0 0 1 0-1.8h2.5a.9.9 0 0 1 0 1.8ZM11.1 14.5v-11a.9.9 0 0 1 1.8 0v11a.9.9 0 0 1-1.8 0ZM7.864 6.364l3.5-3.5a.9.9 0 0 1 1.272 1.272l-3.5 3.5a.9.9 0 0 1-1.272-1.272ZM12.636 2.864l3.5 3.5a.9.9 0 0 1-1.272 1.272l-3.5-3.5a.9.9 0 0 1 1.272-1.272Z",
  ],
};

type IconSize = ComponentProps<typeof GlyphIcon>["size"];

/** `size` as `GlyphIcon` takes it: a px stays that px, a rem grows with the reader's text. */
function iconSize(size: ShareIconProps["size"]): IconSize {
  if (typeof size === "number") return `px(${size})`;
  const [, amount, unit] = /^(\d+(?:\.\d+)?|\.\d+)(px|rem)?$/.exec(size ?? "") ?? [];
  if (amount === undefined) return "text";
  return unit === "rem" ? Number(amount) * 16 : `px(${Number(amount)})`;
}

/** Decorative: the sentence around it already names the action. */
export function ShareIcon({ size }: ShareIconProps): JSX.Element {
  return <GlyphIcon glyph={SHARE_GLYPH} size={iconSize(size)} inline color="inherit" />;
}
