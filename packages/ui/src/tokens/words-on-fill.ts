import { ABSOLUTE_INK } from './absolute-ink.core';
import type { FillRole } from './brand-fill';
import { alpha, isReadable } from './color';
import { type ContrastLevel, resolveContrast } from './contrast.core';
import { tintOf } from './declared-role';
import { type Glass, glassOf } from './glass';
import { absoluteAway, holdContrast, inkOn, isTranslucent, paintedOver, rgbaValues, worstRatio } from './hold-contrast';
import { groundsUnder, inkFor, type InkLayer, type InkTheme, wordOf } from './ink-for';
import { controlFill, fillAround, hoverOver, isAsTyped, isOnOwnFill, paintedBy, type PartPaint } from './page-around';
import { RAISED_PAPER_LIFT } from './raised-paper.core';
import { remember } from './remember';
import { maybeOver, type PaintedRole, roleMark } from './role-paint';

/** The number a word on a fill painted `painted` is held at: a brand's own colour has its label at the theme's number for a brand. */
export const numberOn = (palette: InkTheme['palette'], painted: string): ContrastLevel => {
  const { primary, secondary } = palette as { primary?: FillRole; secondary?: FillRole };
  return [primary, secondary].some((brand) => brand !== undefined && [brand.main, tintOf(brand)].includes(painted)) ? 'brand' : 'text';
};

/** The two inks a plain word is written in. */
type WordInk = 'primary' | 'secondary';
type WordTheme = InkTheme & { palette: { text: Record<WordInk, string> } };

/** `ink` for a plain word inside a filled `Box`: itself where it reads on the fill (under the see-through `wash` a part paints there, as one colour or as a {@link Glass}), else the nearest one that does. Anywhere else it is `ink`. */
export const heldOnFill = (theme: InkTheme, ink: string, wash?: string | Glass, as: ContrastLevel | undefined = theme.paintedOn?.as): string => {
  const fill = isAsTyped(theme) && fillAround(theme);
  return fill ? inkFor(theme, { ink, on: wash === undefined ? [fill] : [fill, typeof wash === 'string' ? wash : glassOf(wash)], as }) : ink;
};

/**
 * The line that shows where a part ends inside a filled `Box`, where nothing it paints there stands out from the fill at the
 * theme's `nonText` number: neither its `ground` nor, where it is `bordered` in `ink`, that border. It is `ink`, or the
 * nearest shade of it that reads against the fill. Nothing where no filled `Box` lies around.
 */
export const edgeOnFill = (theme: InkTheme, ink: string, ground: string, bordered: boolean): string | undefined => {
  const seen = (color: string): string => heldOnFill(theme, color, undefined, 'nonText');
  const own = inkOn(ground, fillAround(theme)?.[0] ?? ground);
  // A see-through ink is seen over the part's own ground, beside the fill.
  const line = inkOn(ink, own);
  const edge = seen(line);
  return seen(own) === own || (bordered && edge === line) ? undefined : edge;
};

/**
 * `edge`, the outline the theme gives a fill the page swallows, for a part that stands on the fill of a `Box` or a gradient
 * `Card`: only where it reads better there than `ring`, the line the part draws otherwise. On the page it is `edge`.
 */
export const edgeOverRing = (theme: InkTheme, edge: string | undefined, ring: string): string | undefined => {
  const around = theme.grounds ?? controlFill(theme);
  if (!edge || !around) return edge;
  return worstRatio(edge, around, 1) > worstRatio(ring, around, 1) ? edge : undefined;
};

/** What lies under a part that paints nothing, over the plain surfaces: the fill of the `Box` around, and the see-through washes laid since. */
export const layersHere = (theme: InkTheme): InkLayer[] => {
  const fill = isAsTyped(theme) && fillAround(theme);
  return [...(fill ? [fill] : []), ...(theme.washes ?? [])];
};

/**
 * The role as a MARK (a spinner, a ring, a line) drawn straight on what lies around the part: the one {@link roleMark} gives
 * on the page, and inside a filled `Box` or on a see-through wash the nearest shade that makes the theme's `nonText` there.
 * A part that names every layer `over` the fill it paints there, none included, keeps the colour as typed where that reads on
 * all of it: the page's own shade is no better on a fill.
 */
export const markHere = (theme: InkTheme, role: PaintedRole, over?: readonly InkLayer[]): string => {
  const mark = roleMark(theme, role);
  const on = [...layersHere(theme), ...(over ?? [])];
  if (on.length === 0) return mark;
  const held = (ink: string): string => inkFor(theme, { ink, on, as: 'nonText' });
  const typed = tintOf(role);
  return over && isAsTyped(theme) && fillAround(theme) && held(typed) === typed ? typed : held(mark);
};

/** `ink`, a colour a host states for a mark, held at the theme's `nonText` on what lies around the part and on the layers `over` it that the part paints. */
export const statedMark = (theme: InkTheme, ink: string, over: readonly InkLayer[] = []): string => inkFor(theme, { ink, on: [...layersHere(theme), ...over], as: 'nonText' });

/** `ink` as a word on the layers `over` what lies around the part, held at the theme's `text` there. */
export const statedWord = (theme: InkTheme, ink: string, over: readonly InkLayer[] = []): string => inkFor(theme, { ink, on: [...layersHere(theme), ...over] });

/** The muted ink as a word (a description, a caption) written straight on what lies around the part, and on the layers `over` it: held at the theme's `text` there, the page included. */
export const mutedHere = (theme: WordTheme, over?: readonly InkLayer[]): string => statedWord(theme, theme.palette.text.secondary, over);

/** `ink` for a word that lies partly on a `mark` beside it (the label of a dial, on its arc): held on both where a shade is, without leaving the theme's number on what lies around. */
export const wordBeside = (theme: InkTheme, ink: string, mark: string): string => {
  const both = statedWord(theme, ink, [maybeOver(mark)]);
  const { text } = resolveContrast(theme.contrast);
  return worstRatio(both, groundsUnder(theme, layersHere(theme)), text) < text ? ink : both;
};

/** The role as a WORD (a link) written straight on what lies around the part: its own word on the page, held on a wash there or on the fill inside a filled `Box`. */
export const roleWordHere = (theme: InkTheme, role: Parameters<typeof wordOf>[0]): string =>
  labelHere(theme, role.main, undefined, inkFor(theme, { ...wordOf(role), on: layersHere(theme) }));

/** `wash` with a layer that is not painted (`transparent`, which has no colour to read) written as one: the ground shows through it whole. */
const drawn = (ink: string, wash: InkLayer): InkLayer => [wash].flat().map((layer) => (layer === 'transparent' ? alpha(ink, 0) : layer));

const best = remember<string>(200);

/**
 * `ink` for the label of a control that paints nothing under it, or a see-through `wash`, on a filled `Box` or a gradient
 * Card: itself where it makes the theme's number for text there, else the nearest one that does. Between stops so far
 * apart that none does, the shade of `ink` that reads highest on its worst one, and never lower than `onPage`, the ink
 * the control has on the page. Anywhere else, `onPage`.
 */
export const labelHere = (theme: InkTheme, ink: string, wash?: InkLayer, onPage = ink): string => {
  const fill = isAsTyped(theme) && controlFill(theme);
  if (!fill) return onPage;
  const on = [fill, ...(theme.washes ?? []), ...(wash === undefined ? [] : [drawn(ink, wash)])];
  const near = inkFor(theme, { ink, on });
  return best(JSON.stringify([ink, onPage, on]), () => {
    const grounds = groundsUnder(theme, on);
    const { text } = resolveContrast(theme.contrast);
    if (worstRatio(near, grounds, text) >= text) return near;
    // No shade makes an endless ratio, so the walk answers with the best there is. It keeps an ink's opacity, which only takes from what it reads at.
    const shade = holdContrast(alpha(ink, 1), grounds, Infinity, ABSOLUTE_INK);
    return worstRatio(onPage, grounds, 0) > worstRatio(shade, grounds, 0) ? onPage : shade;
  }, theme);
};

/**
 * `ink` for an icon on a part that keeps the page's paper inside a filled `Box` or a gradient Card, and lays `share` of the
 * hover wash there under a pointer: the nearest shade that makes the theme's number for a mark on that paper, washed or not, and under
 * the white MUI lays over a paper by night.
 * Anywhere else, a see-through part inside a fill included, it is `ink`.
 */
export const markOnPaper = (theme: InkTheme & Parameters<typeof hoverOver>[0], ink: string, share: number): string => {
  if (!isOnOwnFill(theme) || controlFill(theme)) return ink;
  const wash = hoverOver(theme, share, false);
  return inkFor(theme, { ink, on: [[theme.palette.background.paper, hoverOver(theme, share, true)], RAISED_PAPER_LIFT, [alpha(wash, 0), wash]], as: 'nonText' });
};

/**
 * The ink of a word a part writes straight on what lies around it (a label, a caption), held on the fill of the `Box`
 * around ({@link heldOnFill}). The `Box` hands every ink down as the theme typed it, so a part with a ground of its own
 * reads `palette.text` and keeps its words; only one that paints nothing, or a see-through `wash`, asks here.
 */
export const wordHere = (theme: WordTheme, ink: WordInk, wash?: string | Glass): string =>
  heldOnFill(theme, theme.palette.text[ink], wash);

/** The ink of the words that name none, inside a part that paints `paint`: they inherit the one held on what lies around it. Nothing where the part changes no ground. */
export const wordInside = <T extends WordTheme & Parameters<typeof paintedBy>[0]>(theme: T, paint: PartPaint): string | undefined => {
  const inside = paintedBy(theme, paint);
  return inside === theme ? undefined : wordHere(inside, 'primary');
};

/** What those words read at, inside a part that paints `paint`, on the worst ground they meet there. */
export const readsInside = (theme: WordTheme & Parameters<typeof paintedBy>[0], paint: PartPaint): number => {
  const inside = paintedBy(theme, paint);
  return worstRatio(wordHere(inside, 'primary'), fillAround(inside) ?? [], resolveContrast(theme.contrast).text);
};

type WashedTheme = WordTheme & { palette: { action: { hover: string } } };

/**
 * The ground of a row under the pointer: the theme's hover wash. Where the row's words were calculated on a fill or on a
 * ground of its own, the wash is laid over that one, and turns away from the words where the theme's would dim them. A wash
 * no colour can be read from (`transparent`, a CSS variable) stays as the theme states it.
 */
export const hoverUnderWords = (around: WashedTheme, inside: WashedTheme, ground: string | undefined): string => {
  const wash = around.palette.action.hover;
  const own = inside !== around && ground !== undefined && !isTranslucent(ground) ? [ground] : undefined;
  const on = fillAround(inside) ?? own;
  if (on?.length !== 1 || !isReadable(wash)) return wash;
  const ink = wordHere(inside, 'primary');
  const min = resolveContrast(around.contrast).text;
  const over = paintedOver([wash], on);
  const away = alpha(absoluteAway(ink, ABSOLUTE_INK), rgbaValues(wash)[3] ?? 1);
  return (worstRatio(ink, over, min) >= min ? over : paintedOver([away], on)).join();
};
