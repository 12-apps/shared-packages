import { ABSOLUTE_INK } from './absolute-ink.core';
import { alpha, darken, isReadable, lighten } from './color';
import { type ContrastLevel, resolveContrast } from './contrast.core';
import { dialogPaper } from './dialog-paper';
import { flatTint } from './flat-tint';
import { absoluteOver, holdContrast, paintedOver, worstRatio } from './hold-contrast';
import { CONTRAST_MARGIN, holdContrast as steppedToHold } from './held-pair';
import { type InkLayer, type InkTheme, nearestHeld } from './ink-for';
import { controlFill, isAsTyped, wordGrounds } from './page-around';
import { flatGrounds } from './page-grounds.core';
import { raisedEdgeColor } from './raised-paper.core';
import { remember } from './remember';
import { type PaintedRole, roleWord } from './role-paint';

/**
 * THE WORD AND THE EDGE OF A CONTROL THAT PAINTS NO FILL OF ITS OWN (FUT-8231).
 *
 * An outlined, quiet or glass control is read on whatever lies under it, and nothing tells it which
 * surface of the page that is: so its colours are held on all of them, at the number the theme
 * declares. Inside a filled `Box` or a gradient `Card` what lies there is known, and they are held on
 * that. Renderer-free: MUI's theme on the web and `UiTheme` on native both fit.
 */

/** What these read of a theme, on either renderer. */
type ControlTheme = InkTheme & Parameters<typeof dialogPaper>[0] & SoftTheme;

/** A role's soft tint on either renderer, and the one a host states for it. */
type SoftRole = 'success' | 'warning' | 'error' | 'danger' | 'info';
interface SoftTheme {
  palette: Partial<Record<SoftRole, { main: string }>>;
  uiSoftSignal?: Partial<Record<Exclude<SoftRole, 'danger'>, string>>;
}

/** The surfaces of the page: its ground, the paper and the raised one, and by night each as a Card lifts it, and a dialog's paper. */
const pageSurfaces = (theme: ControlTheme): string[] => {
  const flat = [...flatGrounds(theme), ...[theme.uiSurfaces?.raised ?? []].flat()].filter(isReadable);
  return absoluteOver(flat, ABSOLUTE_INK) === ABSOLUTE_INK.white ? [...flat, ...flat.map((ground) => raisedEdgeColor(ground, 1))] : flat;
};

const dialogSurface = (theme: ControlTheme, page: readonly string[]): string[] =>
  absoluteOver(page, ABSOLUTE_INK) === ABSOLUTE_INK.white ? [dialogPaper(theme)].filter(isReadable) : [];

/** The one ground known to lie under a control: the fill around it, or the grounds its surface states. None on the page. */
const knownGrounds = (theme: ControlTheme): readonly string[] => {
  const fill = isAsTyped(theme) ? controlFill(theme) : (wordGrounds(theme) ?? theme.heldOn ?? (theme.pageTheme ? undefined : theme.grounds));
  return fill?.filter(isReadable) ?? [];
};

/** What lies under a control before it paints anything: the ground that is known, or every surface of the page. */
const groundsAround = (theme: ControlTheme): readonly string[] => {
  const known = knownGrounds(theme);
  if (known.length > 0) return known;
  const page = pageSurfaces(theme);
  return [...page, ...dialogSurface(theme, page)];
};

/** `layers` laid over the grounds, the lowest first; one no ratio can be read from is left out. */
const under = (grounds: readonly string[], layers: readonly InkLayer[]): readonly string[] =>
  layers.reduce<readonly string[]>((below, layer) => {
    const colors = [layer].flat().filter(isReadable);
    return colors.length > 0 ? paintedOver(colors, below) : below;
  }, grounds);

const bothWays = (ink: string, grounds: readonly string[], min: number): string => holdContrast(alpha(ink, 1), grounds, min, ABSOLUTE_INK);

/**
 * The word the same control writes on the page, wherever it stands: what an outline's wash is tinted with. Tinted with the word it
 * writes inside a filled `Box`, the wash would move that fill toward the word, and the label would read less hovered than at rest.
 * At the default number whatever the theme declares: a stricter one is for the word, and a stronger wash would only take from it.
 */
export const pageWord = (theme: ControlTheme, ink: string): string =>
  isReadable(ink) ? steppedToHold(ink, pageSurfaces(theme), resolveContrast().text, ABSOLUTE_INK) : ink;

/**
 * `ink`, or its nearest shade that makes each of `asked`, the one wished for first, on every one of `stacks`; where none does, on
 * the first alone; and the best there is on that, from any of `starts`, where none does either.
 */
const heldOver = (ink: string, stacks: ReadonlyArray<readonly string[]>, asked: readonly number[], starts: readonly string[]): string => {
  const [bare = []] = stacks;
  for (const [grounds, min] of [stacks.flat(), bare].flatMap((on) => asked.map((number) => [on, number] as const))) {
    // The labels' own walk goes one way, to white or to black; between a pale and a deep stop the shade that holds may lie the other way.
    const near = [nearestHeld, bothWays].map((walk) => walk(ink, grounds, min)).find((shade) => worstRatio(shade, grounds, min) >= min);
    if (near) return near;
  }
  // No shade makes an endless ratio, so a walk answers with the best it meets, in the ink's whole opacity: from each of the starts.
  const best = starts.flatMap((from) => [bothWays(from, bare, Infinity), from]);
  return best.reduce((kept, next) => (worstRatio(next, bare, 0) > worstRatio(kept, bare, 0) ? next : kept));
};

const answers = remember<string>(300);

/** A see-through layer of `color`, at `share` of it. One no opacity can be written on is laid whole. */
export const layerOf = (color: string, share: number): string => (isReadable(color) ? alpha(color, share) : color);

/** The first of `inks` that makes the theme's number for `as` over each of `stacks`, else the nearest shade of the first that does. */
const heldHere = (theme: ControlTheme, inks: readonly string[], stacks: ReadonlyArray<readonly InkLayer[]>, as: ContrastLevel): string => {
  const [first = ''] = inks;
  if (!isReadable(first)) return first;
  return answers(JSON.stringify([inks, stacks, as]), () => {
    const around = under(groundsAround(theme), theme.washes ?? []);
    const laid = stacks.map((layers) => under(around, layers));
    const grounds = laid.flat();
    const min = resolveContrast(theme.contrast)[as];
    // On a fill there is one ground, and nothing to spare on it: the nearest shade is asked for what the browser's rounding takes too.
    const asked = knownGrounds(theme).length > 0 ? [min + CONTRAST_MARGIN, min] : [min];
    return inks.find((ink) => isReadable(ink) && worstRatio(ink, grounds, min) >= min) ?? heldOver(first, laid, asked, inks.filter(isReadable).flatMap((ink) => [ink, pageWord(theme, ink)]));
  }, theme);
};

const layersOf = (wash: InkLayer | undefined): readonly InkLayer[] => (wash === undefined ? [] : [wash]);

/**
 * The word of a control that paints nothing under it, or a see-through `wash`. `inks` are asked in order: the one the control
 * has always drawn, then the role's own word. One that reads is returned byte for byte.
 */
export const controlWord = (theme: ControlTheme, inks: readonly string[], wash?: InkLayer): string => heldHere(theme, inks, [layersOf(wash)], 'text');

/** How dark the blur behind a glass control makes the fill under it: it carries in the shadows of what stands beside it, and a press lies over it. */
const BLUR_SHADE = layerOf(ABSOLUTE_INK.black, 0.04);

/** {@link controlWord} over a `wash` that blurs what lies under it. On the page the surfaces it is held on leave room for that; a fill does not. */
export const blurredWord = (theme: ControlTheme, inks: readonly string[], wash: InkLayer): string =>
  heldHere(theme, inks, knownGrounds(theme).length > 0 ? [[wash], [BLUR_SHADE, wash]] : [[wash]], 'text');

/**
 * The line round such a control, `lines` asked in order: seen against what lies around it, and against the `wash` it
 * encloses. Where no one colour is seen against both, it is what lies around that tells where the control ends.
 */
export const controlEdge = (theme: ControlTheme, lines: readonly string[], wash?: InkLayer): string => heldHere(theme, lines, [[], layersOf(wash)], 'nonText');

/** The soft tints of the page: a `Box` painted in one says nothing of it to what stands inside. None where the ground is known. */
const softTints = (theme: ControlTheme): InkLayer | undefined => {
  if (knownGrounds(theme).length > 0) return undefined;
  const { palette, uiSoftSignal } = theme;
  return (['success', 'warning', 'error', 'danger', 'info'] as const).flatMap((role) => {
    const main = palette[role]?.main;
    return (role !== 'danger' && uiSoftSignal?.[role]) || (main ? flatTint(palette.background.paper, main) : []);
  });
};

/**
 * The line of a solid whose fill left the colour it `stood` in so that its word makes a stricter number: that colour, or its
 * nearest shade seen there, where the `fill` is no longer seen against what lies around, a soft tint of the page included.
 * Nothing where the fill still is.
 */
export const movedFillLine = (theme: ControlTheme, stood: string, fill: string): string | undefined => {
  if (fill === stood) return undefined;
  const tints = softTints(theme);
  return controlEdge(theme, [fill], tints) === fill ? undefined : controlEdge(theme, [stood], tints);
};

/** How far the word of a quiet control starts from its role's `main`, which is chosen to lie under white. */
const QUIET_STEP = { night: 0.35, day: 0.3 };

/** Where the word of a control with neither fill nor edge starts: a step off `main`, lighter by night and darker by day. {@link controlWord} holds it. */
export const quietShade = ({ main }: { main: string }, mode: string | undefined): string =>
  !isReadable(main) ? main : mode === 'dark' ? lighten(main, QUIET_STEP.night) : darken(main, QUIET_STEP.day);

/** How much of its colour MUI's `outlined` button draws its line in at rest. */
const OUTLINED_LINE_SHARE = 0.5;

/** The colours MUI's `outlined` button writes, at rest and under a pointer. */
type OutlinedInks = { color: string; borderColor: string };

/** The word and the line of a MUI `outlined` button in `role`, which MUI paints in `main` whatever lies under it; its hover wash is `hover` of that. */
export const outlinedAction = (theme: ControlTheme, role: PaintedRole, hover: number): OutlinedInks & { '&:hover': OutlinedInks } => {
  const words = [role.main, roleWord(role)];
  const wash = layerOf(role.main, hover);
  return {
    color: controlWord(theme, words),
    borderColor: controlEdge(theme, [layerOf(role.main, OUTLINED_LINE_SHARE), role.main]),
    '&:hover': { color: controlWord(theme, words, wash), borderColor: controlEdge(theme, [role.main], wash) },
  };
};
