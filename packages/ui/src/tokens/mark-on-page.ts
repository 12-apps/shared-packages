import { MARK_MARGIN } from './brand-palette.constants';
import { alpha, blend, exactLuminance, isReadable, ratioOf, rgbValues } from './color';
import { resolveContrast } from './contrast.core';
import { inkOn, isTranslucent, laidOver, worstRatio } from './hold-contrast';
import { cardSurfaces, type InkTheme, plainSurfaces } from './ink-for';
import type { RendererTheme } from './renderer-theme';

/** How many times the way back toward the page is halved: the mark lands within a thousandth of it. */
const HALVINGS = 10;

/** How a mark shows on the worst of `grounds`, measured as the palette measures the mark it holds: on the luminance as it is, not rounded. */
const shows = (mark: string, grounds: readonly string[]): number => {
  const light = (colour: string): number => exactLuminance(rgbValues(colour));
  return Math.min(...grounds.map((ground) => ratioOf(light(mark), light(ground))));
};

/**
 * THE QUIET MARK THAT LIES ON THE PAGE: a hatch, a rail (FUT-8238).
 *
 * `action.disabled` is held as a mark on every plain surface of the theme, and by night on the lifted paper of a
 * Card too. That paper is the lightest of them, so on the page and the plain paper the mark is stronger than a mark
 * has to be, and whatever is painted over it (the hours on a break's stripes, a slider's fill on its rail) reads
 * lower. So an opaque mark is taken back toward the page, as far as it still reads on the page and the plain paper at
 * the theme's `nonText` and the margin the palette keeps over it, solved by the palette or typed by a host. The lifted
 * paper is not measured: on one, the quiet mark shows less than the palette's.
 *
 * The mark is the palette's own where nothing is lifted (by day), where it is under that number already, and where it
 * is see-through or cannot be read.
 */
export function markOnPage(theme: RendererTheme & InkTheme): string {
  const { action, background } = theme.palette;
  const page = background.default;
  const typed = action.disabled;
  if (!isReadable(page) || isTranslucent(typed)) return typed;
  const plain = plainSurfaces(theme);
  if (worstRatio(typed, cardSurfaces(theme), 1) >= worstRatio(typed, plain, 1)) return typed;
  const floor = resolveContrast(theme.contrast).nonText + MARK_MARGIN;
  let [held, lost] = [0, 1];
  for (let halving = 0; halving < HALVINGS; halving += 1) {
    const share = (held + lost) / 2;
    if (shows(blend(typed, page, share), plain) >= floor) held = share;
    else lost = share;
  }
  return held === 0 ? typed : blend(typed, page, held);
}

/**
 * The mark laid at `share` under a `fill` that runs along it (a slider's rail under its track): the quiet one of
 * {@link markOnPage} where the fill reads better over it, else the palette's own. A fill darker than the rail by
 * night stands out by the rail's light, so its rail stays.
 */
export function markUnder(theme: RendererTheme & InkTheme, fill: string, share: number): string {
  const { action, background } = theme.palette;
  const quiet = markOnPage(theme);
  const reads = (mark: string): number => worstRatio(fill, [laidOver(background.default, inkOn(mark, background.default), share)], 1);
  return alpha(reads(quiet) > reads(action.disabled) ? quiet : action.disabled, share);
}

/**
 * Whether a hatch of {@link markOnPage} may lie under words in `ink`, in a block painted `fill` (opaque, as it is seen):
 * the ink reads at the theme's declared `text` on the stripes and on the page between them, or it reads on them at least
 * as well as on `fill`, where clearing the hatch away would leave the words lower. Otherwise the hatch has to keep clear
 * of the words, and no quieter or louder mark is the answer: a stripe at `nonText` from the page with the ink at `text`
 * from it asks the product of the two between ink and page (21:1 at 7 and 3), and an ink calculated for another fill may
 * not read on the page at all.
 */
export function readsOnHatch(theme: RendererTheme & InkTheme, ink: string, fill: string): boolean {
  const page = theme.palette.background.default;
  const { text } = resolveContrast(theme.contrast);
  const onHatch = worstRatio(ink, [inkOn(markOnPage(theme), page), page], text);
  return onHatch >= Math.min(text, worstRatio(ink, [fill], text));
}
