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
import { Icon } from "@12-apps/ui/icons";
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
 * The outline of eight strokes 1.8 wide with round ends, FILLED, because a
 * glyph is only ever filled. One path, every part wound the same way: where two
 * parts overlap, a translucent text colour is painted once.
 */
const OUTLINE = [
  // the box, from its left lip round to its right one
  "M8 12.4L5.5 12.4A.9.9 0 0 1 5.5 10.6L8 10.6A.9.9 0 0 1 8 12.4Z",
  "M6.4 11.5L6.4 19.5A.9.9 0 0 1 4.6 19.5L4.6 11.5A.9.9 0 0 1 6.4 11.5Z",
  "M5.5 18.6L18.5 18.6A.9.9 0 0 1 18.5 20.4L5.5 20.4A.9.9 0 0 1 5.5 18.6Z",
  "M17.6 19.5L17.6 11.5A.9.9 0 0 1 19.4 11.5L19.4 19.5A.9.9 0 0 1 17.6 19.5Z",
  "M18.5 12.4L16 12.4A.9.9 0 0 1 16 10.6L18.5 10.6A.9.9 0 0 1 18.5 12.4Z",
  // the arrow leaving it
  "M11.1 14.5L11.1 3.5A.9.9 0 0 1 12.9 3.5L12.9 14.5A.9.9 0 0 1 11.1 14.5Z",
  "M7.864 6.364L11.364 2.864A.9.9 0 0 1 12.636 4.136L9.136 7.636A.9.9 0 0 1 7.864 6.364Z",
  "M12.636 2.864L16.136 6.364A.9.9 0 0 1 14.864 7.636L11.364 4.136A.9.9 0 0 1 12.636 2.864Z",
].join("");

const SHARE_GLYPH = { name: "IosShare", paths: [OUTLINE] };

type IconSize = ComponentProps<typeof Icon>["size"];

/** `size` as `Icon` takes it: a px stays that px, a rem grows with the reader's text. */
function iconSize(size: ShareIconProps["size"]): IconSize {
  if (typeof size === "number") return `px(${size})`;
  const [, amount, unit] = /^(\d+(?:\.\d+)?|\.\d+)(px|rem)?$/.exec(size ?? "") ?? [];
  if (amount === undefined) return "text";
  return unit === "rem" ? Number(amount) * 16 : `px(${Number(amount)})`;
}

/** Decorative: the sentence around it already names the action. */
export function ShareIcon({ size }: ShareIconProps): JSX.Element {
  return <Icon glyph={SHARE_GLYPH} size={iconSize(size)} inline color="inherit" />;
}
