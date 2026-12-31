import { ABSOLUTE_INK } from './absolute-ink.core';
import { alpha, decomposeColor, mix, recomposeColor } from './color';
import { disabledInk, type DisabledTheme } from './disabled-ink';
import { paintedOver } from './hold-contrast';
import { inkFor } from './ink-for';
import { type NoticeTheme, surroundings } from './notice';
import { remember } from './remember';
import { chosenSolid, type ToggleRequest, type ToggleState } from './toggle-paint';

/**
 * THE COLOURS OF A TOGGLE GROUP, FOR BOTH RENDERERS (FUT-8235): what a part paints not chosen, chosen, under a pointer and
 * off in each look, and the ink of its words there, held at the number the theme declares on what really lies under it.
 */

interface TonePalette {
  mode: 'light' | 'dark';
  divider: string;
  text: { primary: string; disabled: string };
  background: { paper: string };
}

type GroupTheme = Omit<NoticeTheme, 'palette'> & Parameters<typeof chosenSolid>[0] & DisabledTheme & {
  palette: TonePalette & { text: { secondary: string }; action: { hover: string; disabledBackground: string } };
};

export interface GroupRequest {
  look: 'grouped' | 'segmented' | 'fit' | 'framed';
  tone?: 'surface' | 'field';
  /** The name of the colour and the role it names. */
  color: string;
  role: ToggleRequest['role'];
  /** `outlined` is the tint: every part on the paper, the chosen one in a tenth of the colour, with its dark step as the ink. */
  selection?: 'fill' | 'quiet' | 'inverse' | 'outlined';
  gradient?: boolean;
  glass?: boolean;
  /** The ground of a frame that is not the paper. */
  frame?: string;
  /** The word of a part that is not chosen, where a renderer has its own; the body ink unless named. */
  word?: string;
  /** The wash of a quiet choice, where a renderer has its own. */
  quietWash?: string;
}

/** A part in one state, and the image over its ground when it has one. */
export interface GroupPart extends ToggleState {
  image?: string;
}

export interface GroupColours {
  rest: GroupPart;
  hover: GroupPart;
  chosen: GroupPart;
  chosenHover: GroupPart;
  off: GroupPart;
  chosenOff: GroupPart;
  /** The keyboard's ring, on what lies around a part. */
  ring: string;
  /** The hairline inside a quiet choice. */
  mark: string;
  /** The glass frame's ground and its line. */
  pane: string;
  paneEdge: string;
  /** Every opaque colour that may lie under what the caller puts inside a part, not chosen, chosen and off. */
  stands: { rest: readonly string[]; chosen: readonly string[]; off: readonly string[]; chosenOff: readonly string[] };
}

/** How much of a colour its tint keeps. */
const TINT_SHARE = 0.1;

/** The choices that carry no brand colour, their ring included. */
const NEUTRAL: ReadonlySet<GroupRequest['selection']> = new Set(['quiet', 'inverse']);

const NOTHING = 'transparent';
const WASH = { quiet: 0.08, quietHover: 0.12, glass: 0.1, glassEdge: 0.2 } as const;

/** `a` moved `t` (0–1) of the way to `b`, channel by channel, opaque (alpha is not read). */
export function mixOpaque(a: string, b: string, t: number): string {
  const from = decomposeColor(a).values;
  const to = decomposeColor(b).values;
  const at = (index: number): number => Math.round(from[index]! + (to[index]! - from[index]!) * t);
  return recomposeColor({ type: 'rgb', values: [at(0), at(1), at(2)] });
}

/**
 * The field hairline (#C4CCC2 by day on the house palette): a third of the way from the divider to the disabled ink.
 * Alpha included (`mix`): both are translucent on MUI's default palette, and `mixOpaque`, which reads only rgb, drew
 * the line solid black by day and white by night there (FUT-6981). An opaque palette gets the same line as before.
 */
export const fieldLineOf = (palette: TonePalette): string => mix(palette.divider, palette.text.disabled, 0.37);

/** A field's own ground: white by day, the paper surface by night. */
export const fieldGroundOf = (palette: TonePalette): string => (palette.mode === 'dark' ? palette.background.paper : ABSOLUTE_INK.white);

/** The grounds of a part that is off (FUT-3830): the chosen one darker, so a control that is off still says which is chosen. */
export const greyedOf = (palette: GroupTheme['palette'], tone: GroupRequest['tone']): { ground: string; chosenGround: string } => {
  if (tone !== 'field') return { ground: palette.background.paper, chosenGround: palette.action.disabledBackground };
  const field = fieldGroundOf(palette);
  return { ground: mixOpaque(field, palette.text.primary, 0.06), chosenGround: mixOpaque(field, palette.text.primary, 0.18) };
};

/** Where the parts stand: the ground of one not chosen, and the opaque colours seen through a part. */
const seatOf = (theme: GroupTheme, { look, tone, glass, frame, selection }: GroupRequest): { ground: string; behind: readonly string[]; hover: string } => {
  const { palette } = theme;
  const around = surroundings(theme);
  const { hover } = palette.action;
  if (look === 'framed') {
    const ground = frame ?? palette.background.paper;
    return { ground, behind: [ground], hover };
  }
  if (look === 'grouped') {
    const behind = glass ? paintedOver([alpha(palette.background.paper, WASH.glass)], around) : around;
    return { ground: selection === 'outlined' ? palette.background.paper : NOTHING, behind, hover };
  }
  const ground = tone === 'field' ? fieldGroundOf(palette) : palette.background.paper;
  return { ground, behind: around, hover: tone === 'field' ? ground : hover };
};

/** A chosen part's own ground, at rest and under a pointer, and the ink it asks for; a solid's ink is its own answer. */
interface Choice {
  ground: string;
  hover: string;
  ink: string;
  answered?: boolean;
  /** The second end of a gradient. */
  to?: string;
}

const solidOf = (theme: GroupTheme, { color, role, gradient }: GroupRequest, steady: boolean): Choice => {
  const solid = chosenSolid(theme, color, role);
  return { ground: solid.fill, hover: steady ? solid.fill : solid.hover, ink: solid.ink, answered: true, to: gradient ? solid.hover : undefined };
};

const choiceOf = (theme: GroupTheme, request: GroupRequest): Choice => {
  const { look, selection, role, quietWash } = request;
  const { text, background } = theme.palette;
  const steady = look === 'framed';
  if (selection === 'quiet' && (steady || look === 'grouped')) {
    const ground = quietWash ?? alpha(text.primary, WASH.quiet);
    return { ground, hover: steady ? ground : alpha(text.primary, WASH.quietHover), ink: text.primary };
  }
  if (selection === 'outlined') {
    const tint = alpha(role.main, TINT_SHARE);
    return { ground: tint, hover: tint, ink: role.dark };
  }
  if (selection === 'inverse' && steady) return { ground: text.primary, hover: text.primary, ink: background.default };
  return solidOf(theme, request, steady);
};

const calculated = (theme: GroupTheme, request: GroupRequest): GroupColours => {
  const { palette } = theme;
  const { look, tone } = request;
  const seat = seatOf(theme, request);
  const seen = (ground: string): readonly string[] => (ground === NOTHING ? seat.behind : paintedOver([ground], seat.behind));
  const held = (ink: string, on: readonly string[]): string => inkFor(theme, { ink, on: [[...new Set(on)]] });
  const line = (ink: string, on: readonly string[]): string => inkFor(theme, { ink, on: [on], as: 'nonText' });

  const choice = choiceOf(theme, request);
  const sweep = (from: string): string | undefined => (choice.to ? `linear-gradient(135deg, ${from}, ${choice.to})` : undefined);
  const under = (ground: string): readonly string[] => (choice.to ? [ground, choice.to] : seen(ground));
  const [chosenOn, chosenHoverOn] = [under(choice.ground), under(choice.hover)];
  const chosenInk = (on: readonly string[]): string => (choice.answered ? choice.ink : held(choice.ink, on));

  const [restOn, hoverOn] = [seen(seat.ground), seen(seat.hover)];
  const chosen = { ground: choice.ground, ink: chosenInk(chosenOn), image: sweep(choice.ground) };
  // A grouped part keeps its grounds while it is off; the framed and joined looks grey them.
  const greyed = look === 'grouped' ? undefined : greyedOf(palette, tone);
  const grey = (ground: string): GroupPart => ({ ground, ink: disabledInk(theme, { on: seen(ground) }) });
  const dimmed = greyed
    ? { off: grey(greyed.ground), chosenOff: grey(greyed.chosenGround) }
    : { off: grey(seat.ground), chosenOff: { ...chosen, ink: disabledInk(theme, { on: chosenOn, from: chosen.ink }) } };

  return {
    rest: { ground: seat.ground, ink: held(request.word ?? palette.text.primary, restOn) },
    hover: { ground: seat.hover, ink: held(request.word ?? palette.text.primary, hoverOn) },
    chosen,
    chosenHover: { ground: choice.hover, ink: chosenInk(chosenHoverOn), image: sweep(choice.hover) },
    ...dimmed,
    ring: line(NEUTRAL.has(request.selection) ? palette.text.primary : request.role.main, seat.behind),
    mark: line(palette.text.secondary, chosenOn),
    pane: alpha(palette.background.paper, WASH.glass),
    paneEdge: alpha(palette.divider, WASH.glassEdge),
    stands: { rest: [...new Set([...restOn, ...hoverOn])], chosen: [...new Set([...chosenOn, ...chosenHoverOn])], off: seen(dimmed.off.ground), chosenOff: greyed ? seen(greyed.chosenGround) : chosenOn },
  };
};

/** What a part paints as it stands. */
export const partOf = (colours: GroupColours, chosen: boolean, off: boolean): GroupPart => {
  if (off) return chosen ? colours.chosenOff : colours.off;
  return chosen ? colours.chosen : colours.rest;
};

/** The opaque colours under what an option holds. */
export const standsOf = ({ stands }: GroupColours, chosen: boolean, off: boolean): readonly string[] => {
  if (off) return chosen ? stands.chosenOff : stands.off;
  return chosen ? stands.chosen : stands.rest;
};

const looks = remember<GroupColours>(200);

export const toggleGroupColours = (theme: GroupTheme, request: GroupRequest): GroupColours => looks(JSON.stringify(request), () => calculated(theme, request), theme);
