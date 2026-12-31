import { ABSOLUTE_INK } from './absolute-ink.core';
import { alpha, isReadable } from './color';
import { type ChoiceMark, choiceColours } from './choice-paint';
import { type ControlWord, controlWord } from './control-word';
import { resolveContrast } from './contrast.core';
import { disabledInk } from './disabled-ink';
import { absoluteAway, paintedOver, rgbaValues, worstRatio } from './hold-contrast';
import { cardSurfaces, inkFor } from './ink-for';
import { surroundings } from './notice';
import { sweepPoints } from './notice-gradient';
import { backOnPage } from './page-around';
import { remember } from './remember';
import { chosenSolid, type ControlRole } from './toggle-paint';

/**
 * THE COLOURS OF A RADIO GROUP, FOR BOTH RENDERERS (FUT-8235): what a row, a card, a pill and a segment paint in each
 * state, and the inks on them, held at the numbers the theme declares on everything that can lie there. What answers a
 * press lies UNDER the words, and is counted here.
 */

type RadioTheme = Parameters<typeof chosenSolid>[0] & {
  palette: { divider: string; text: { secondary: string }; action: { hover: string; selected: string } };
};

/** The share of its colour each wash keeps. */
export const RADIO_WASH = {
  row: 0.08,
  card: { compact: 0.08, roomy: 0.05, glass: 0.1, hovered: 0.02, grown: 0.1 },
  pill: { hover: 0.1, press: 0.2, glass: 0.8 },
  track: 0.05,
  segmentHover: 0.08,
  inner: 0.1,
  pane: 0.1,
  paneEdge: 0.2,
} as const;
const HALO = { card: 0.2, chosenCard: 0.4, shadow: 0.05 } as const;
const NOTHING = 'transparent';

/** A `gradient` as it is painted, from corner to corner. */
const swept = (stops: readonly string[]): string => `linear-gradient(135deg, ${stops.join(', ')})`;
const unique = (colours: readonly string[]): string[] => [...new Set(colours)];
/** `under`, and what each of `washes` laid in turn makes of all of it. */
const washed = (under: readonly string[], ...washes: readonly string[]): string[] =>
  unique(washes.reduce<readonly string[]>((seen, wash) => [...seen, ...paintedOver([wash], seen)], under));

/** Whether `ink` makes the number the theme declares for text on every one of `grounds`. */
const isRead = (theme: RadioTheme, ink: string, grounds: readonly string[]): boolean => {
  const { text } = resolveContrast(theme.contrast);
  return worstRatio(ink, grounds, text) >= text;
};

/** `colour` moved so many 8-bit steps on every channel. */
const stepped = (colour: string, step: number): string => {
  const [r = 0, g = 0, b = 0] = rgbaValues(colour).map((value) => Math.min(255, Math.max(0, Math.round(value) + step)));
  return `rgb(${r}, ${g}, ${b})`;
};

/**
 * `grounds`, and the two pixels beside each one a wash made. A renderer keeps a wash's share and what it makes in whole
 * 8-bit steps, so an ink that stops at just its number on the blend reads under it on the pixel. Each of the `layers` laid
 * one over another adds a step.
 */
const asPixels = (theme: RadioTheme, grounds: readonly string[], layers = 1): string[] => {
  const plain = new Set([...surroundings(theme), ...cardSurfaces(backOnPage(theme)), theme.palette.background.paper]);
  return grounds.flatMap((ground) => (plain.has(ground) || !isReadable(ground) ? [ground] : [ground, stepped(ground, -layers), stepped(ground, layers)]));
};

const inksOn = (theme: RadioTheme, grounds: readonly string[]) => ({
  text: (ink: string): string => inkFor(theme, { ink, on: [grounds] }),
  line: (ink: string): string => inkFor(theme, { ink, on: [grounds], as: 'nonText' }),
});

/** The ink of a word on a tint: held on its pixels where an ink reads on all of them, else on the blends. */
const wordOn = (theme: RadioTheme, ink: string, grounds: readonly string[], layers?: number): string => {
  const pixels = asPixels(theme, grounds, layers);
  const held = inksOn(theme, pixels).text(ink);
  return isRead(theme, held, pixels) ? held : inksOn(theme, grounds).text(ink);
};

/** A card's own wash, and the one that grows over it. */
const CARD_LAYERS = 2;

/** One ink for a part at rest and under a pointer. Where none reads on both, as on a ground between light and dark, it is held where the part rests. */
const settled = (theme: RadioTheme, ink: string, all: readonly string[], rest: readonly string[]): string => {
  const onAll = wordOn(theme, ink, all, CARD_LAYERS);
  return isRead(theme, onAll, all) ? onAll : wordOn(theme, ink, rest, CARD_LAYERS);
};

/** The colour of a group of roomy cards, and whether the chosen one glows; or (`pill`) of a group of pills. */
export interface BesideCard extends ControlRole {
  glow?: boolean;
  pill?: boolean;
}

/**
 * What a part writes under a pointer, and what grows there under a finger: the colour's own wash where the ink still reads
 * on it, else light or dark away from the ink, which a press can only make easier to read.
 */
const underPointer = (theme: RadioTheme, ink: string, hovered: readonly string[], own?: string): { ink: string; press: string } => {
  if (own) {
    const pressed = washed(hovered, own);
    const onBoth = wordOn(theme, ink, pressed, 2);
    if (isRead(theme, onBoth, pressed)) return { ink: onBoth, press: own };
  }
  const held = inksOn(theme, hovered).text(ink);
  return { ink: held, press: alpha(absoluteAway(held, ABSOLUTE_INK), RADIO_WASH.inner) };
};

/**
 * What a roomy card makes of the ground its group's label and helper stand on: a blur is half of its share at its edge. Under
 * a pointer that is the card's halo and its shadow; a chosen one that glows lays its light twice. A pill's halo falls away
 * from the label above it: half as much of it is left there, and no shadow.
 */
const besideCard = (theme: RadioTheme, { role, glow, pill }: BesideCard): string[] => {
  if (pill) return washed(surroundings(theme), alpha(role.main, HALO.card / 4));
  const light = alpha(role.main, HALO.chosenCard / 2);
  const pointed = [alpha(role.main, HALO.card / 2), alpha(ABSOLUTE_INK.black, HALO.shadow)];
  return washed(surroundings(theme), ...(glow ? [light, light] : pointed));
};

/** The see-through pane of the glass looks, its hairline, and what it makes of the ground. */
export const radioPane = (theme: RadioTheme, around: readonly string[] = surroundings(theme)): { pane: string; edge: string; grounds: readonly string[] } => {
  const pane = alpha(theme.palette.background.paper, RADIO_WASH.pane);
  return { pane, edge: alpha(theme.palette.divider, RADIO_WASH.paneEdge), grounds: paintedOver([pane], around) };
};

export interface WordPlace {
  glass?: boolean;
  /** The roomy card, or the pill, the word stands beside. */
  card?: BesideCard;
}

/** A word of the group itself: its label, which may stand on a pane, and its helper; either may stand beside a roomy card or a pill. */
export const radioWord = (theme: RadioTheme, word: ControlWord, { glass, card }: WordPlace = {}): string => {
  const place = (around?: readonly string[]) => (glass ? radioPane(theme, around).grounds : around);
  const beside = place(card && besideCard(theme, card));
  const pixels = beside && asPixels(theme, beside);
  const onPixels = controlWord(theme, word, pixels);
  const ink = !pixels || isRead(theme, onPixels, pixels) ? onPixels : controlWord(theme, word, beside);
  // Light that glows is there at rest, a pointer's is not.
  return !beside || card?.glow || isRead(theme, ink, beside) ? ink : controlWord(theme, word, place());
};

export interface RadioWords {
  word: string;
  note: string;
}

export interface RadioRowColours {
  /** The chosen row's tint and edge, and the ground of one that is off. */
  chosen: string;
  edge: string;
  off: string;
  /** The tag behind the description of a row that is off. */
  tag: string;
  un: RadioWords;
  on: RadioWords;
  /** The word is quiet; the note, which says why, is read as any other. */
  offWords: RadioWords;
  marks: { un: ChoiceMark; on: ChoiceMark; off: string };
}

const rowOf = (theme: RadioTheme, { role }: ControlRole, isFramed: boolean): RadioRowColours => {
  const { text, action } = theme.palette;
  const around = surroundings(theme);
  const chosen = alpha(role.main, RADIO_WASH.row);
  const [onChosen, onOff] = isFramed ? [paintedOver([chosen], around), paintedOver([action.hover], around)] : [around, around];
  const tagged = isFramed ? paintedOver([action.selected], onOff) : onOff;
  const wordsOn = (grounds: readonly string[]): RadioWords => ({ word: wordOn(theme, text.primary, grounds), note: wordOn(theme, text.secondary, grounds) });
  return {
    chosen,
    edge: inksOn(theme, washed(around, chosen)).line(role.main),
    off: action.hover,
    tag: action.selected,
    un: wordsOn(around),
    on: wordsOn(onChosen),
    offWords: { word: disabledInk(theme, { on: onOff }), note: wordOn(theme, text.secondary, tagged) },
    marks: { un: choiceColours(theme, role).un, on: choiceColours(theme, role, onChosen).on, off: disabledInk(theme, { on: onOff }) },
  };
};

const rows = remember<RadioRowColours>(100);

/** One option of the plain list, or (`isFramed`) of the `rows` look, which paints a frame round each. */
export const radioRow = (theme: RadioTheme, request: ControlRole, isFramed: boolean): RadioRowColours =>
  rows(JSON.stringify([request, isFramed]), () => rowOf(theme, request, isFramed), theme);

export interface CardRequest extends ControlRole {
  selected?: boolean;
  compact?: boolean;
  glass?: boolean;
  gradient?: boolean;
}

export interface RadioCardColours {
  ground: string;
  /** Under a pointer: the same ground for a compact card. */
  hover: string;
  /** The two ends of a chosen `gradient`. */
  sweep?: readonly [string, string];
  image?: string;
  /** What grows from the centre of a roomy card, and its paint there. */
  grown: string;
  wash: string;
  /** The line round a chosen card, one under a pointer, and the keyboard's ring. */
  edge: string;
  pane: string;
  halo: { hover: string; chosen: string };
  word: string;
  note: string;
  icon: string;
  /** The word and the icon of a card that is off. */
  offWord: string;
  mark: string;
  offMark: string;
  /** What a see-through card lays under what the caller puts inside, each step over the one before; none for one of paper. */
  layers?: readonly (readonly string[])[];
}

const cardGround = ({ background }: RadioTheme['palette'], { role, selected, compact, glass }: CardRequest): string => {
  if (compact) return selected ? alpha(role.main, RADIO_WASH.card.compact) : background.paper;
  if (glass) return alpha(selected ? role.main : background.paper, RADIO_WASH.card.glass);
  return selected ? alpha(role.main, RADIO_WASH.card.roomy) : background.paper;
};

/** Whether what lies around shows through: a chosen card and a `glass` one are washes, any other is paper. */
const seesThrough = ({ selected, compact, glass }: CardRequest): boolean => Boolean(selected || (glass && !compact));

/** The pointer's tint takes the place of a wash; on paper it is laid over it, or the paper would go and leave its words on what lies around. */
const cardHover = (request: CardRequest, ground: string): string => {
  if (request.compact) return ground;
  const tint = alpha(request.role.main, RADIO_WASH.card.hovered);
  return seesThrough(request) ? tint : (paintedOver([tint], [ground])[0] ?? ground);
};

/** Every opaque colour under a card's words: at rest, and with the pointer's tint too, each with the wash that grows over it. A gradient takes the place of the resting ground. */
const cardGrounds = (theme: RadioTheme, request: CardRequest, { ground, hover, sweep, grown }: Pick<RadioCardColours, 'ground' | 'hover' | 'sweep' | 'grown'>): { rest: string[]; all: string[] } => {
  const around = surroundings(theme);
  // The paper of a card is the page's own, whatever fill the group stands on.
  const paper = cardSurfaces(backOnPage(theme));
  const isWash = seesThrough(request);
  const rest = isWash ? paintedOver(sweep ?? [ground], around) : paper;
  if (request.compact) return { rest, all: rest };
  const hovered = isWash ? paintedOver([hover], around) : [hover, ...paintedOver([alpha(request.role.main, RADIO_WASH.card.hovered)], paper)];
  const pointed = sweep ? paintedOver(sweep, hovered) : hovered;
  // The wash has grown on a chosen card, and only starts under a pointer on another.
  return { rest: request.selected ? washed(rest, grown) : rest, all: washed(unique([...rest, ...pointed]), grown) };
};

const layersOf = (request: CardRequest, { ground, hover, sweep, grown }: Pick<RadioCardColours, 'ground' | 'hover' | 'sweep' | 'grown'>): RadioCardColours['layers'] => {
  const { selected, compact, role } = request;
  if (!seesThrough(request)) return undefined;
  return selected && !compact ? [[ground, hover, ...(sweep ?? [])], [alpha(role.main, 0), grown]] : [[ground]];
};

const cardOf = (theme: RadioTheme, request: CardRequest): RadioCardColours => {
  const { role, selected, compact, gradient } = request;
  const { main, light } = role;
  const { text, divider } = theme.palette;
  const ground = cardGround(theme.palette, request);
  const grown = alpha(main, RADIO_WASH.card.grown);
  const painted = {
    ground,
    hover: cardHover(request, ground),
    grown,
    ...(gradient && selected && !compact && { sweep: [grown, alpha(light, RADIO_WASH.card.roomy)] as const }),
  };
  const { rest, all: grounds } = cardGrounds(theme, request, painted);
  const word = (ink: string): string => settled(theme, ink, grounds, rest);
  const { on, un } = choiceColours(theme, role, grounds);
  const off = disabledInk(theme, { on: rest });
  return {
    ...painted,
    image: painted.sweep && swept(painted.sweep),
    wash: `radial-gradient(circle, ${grown} 0%, transparent 70%)`,
    // Paper is told from what lies around it, where the keyboard's ring is drawn too.
    edge: inksOn(theme, washed(surroundings(theme), ...(seesThrough(request) ? [ground] : []))).line(main),
    pane: alpha(divider, RADIO_WASH.paneEdge),
    halo: { hover: alpha(main, HALO.card), chosen: alpha(main, HALO.chosenCard) },
    // Compact: the tint and the edge say chosen; the name stays the body ink.
    word: word(selected && !compact ? main : text.primary),
    note: word(text.secondary),
    icon: word(selected ? main : text.secondary),
    offWord: off,
    mark: selected ? on.rest : un.rest,
    offMark: off,
    layers: layersOf(request, painted),
  };
};

const cards = remember<RadioCardColours>(200);

export const radioCard = (theme: RadioTheme, request: CardRequest): RadioCardColours => cards(JSON.stringify(request), () => cardOf(theme, request), theme);

export interface RadioFace {
  ground: string;
  ink: string;
}

export interface RadioPartColours {
  rest: RadioFace;
  hover: RadioFace;
  /** The ink of one that is off, on its ground at rest. */
  off: string;
  /** Its edge when chosen or under a pointer, a segment's underline, and the keyboard's ring. */
  line: string;
  halo: string;
  /** What grows under a finger. */
  press: string;
}

export interface PillRequest extends ControlRole {
  selected?: boolean;
  glass?: boolean;
  gradient?: boolean;
}

export interface RadioPillColours extends RadioPartColours {
  sweep?: readonly [string, string];
  image?: string;
  /** The hairline of a `glass` one. */
  pane: string;
}

const pillFaces = (theme: RadioTheme, { color, role, selected, glass, gradient }: PillRequest) => {
  const around = surroundings(theme);
  if (selected) {
    const { fill, hover, ink } = chosenSolid(theme, color, role);
    const sweep = gradient ? ([fill, hover] as const) : undefined;
    const see = (solid: string): string => (glass && !sweep ? alpha(solid, RADIO_WASH.pill.glass) : solid);
    return { ground: see(fill), hover: see(hover), ink, sweep, on: sweep && sweepPoints(...sweep), isAnswered: !glass || Boolean(sweep) };
  }
  const ground = glass ? radioPane(theme).pane : NOTHING;
  return { ground, hover: alpha(role.main, RADIO_WASH.pill.hover), ink: theme.palette.text.primary, on: glass ? undefined : around, isAnswered: false };
};

const pillOf = (theme: RadioTheme, request: PillRequest): RadioPillColours => {
  const { role, selected } = request;
  const around = surroundings(theme);
  const { ground, hover, ink, sweep, on, isAnswered } = pillFaces(theme, request);
  const [restOn, hoverOn] = [on ?? paintedOver([ground], around), sweep ? (on ?? around) : paintedOver([hover], around)];
  const held = (grounds: readonly string[]): string => (isAnswered ? ink : inksOn(theme, grounds).text(ink));
  const pointed = isAnswered
    ? { ink, press: alpha(absoluteAway(ink, ABSOLUTE_INK), RADIO_WASH.inner) }
    : underPointer(theme, ink, hoverOn, selected ? undefined : alpha(role.main, RADIO_WASH.pill.press));
  return {
    rest: { ground, ink: held(restOn) },
    hover: { ground: hover, ink: pointed.ink },
    off: disabledInk(theme, { on: restOn, ...(selected && { from: held(restOn) }) }),
    line: inksOn(theme, around).line(role.main),
    halo: alpha(role.main, HALO.card),
    press: pointed.press,
    sweep,
    image: sweep && swept(sweep),
    pane: radioPane(theme).edge,
  };
};

const pills = remember<RadioPillColours>(200);

export const radioPill = (theme: RadioTheme, request: PillRequest): RadioPillColours => pills(JSON.stringify(request), () => pillOf(theme, request), theme);

export interface RadioSegmentColours extends RadioPartColours {
  /** The wash behind every segment, and its hairline. */
  track: string;
  pane: string;
  /** The soft shade inside a chosen one. */
  inner: string;
}

const segmentOf = (theme: RadioTheme, { role, selected, glass }: PillRequest): RadioSegmentColours => {
  const { background, text } = theme.palette;
  const { pane, edge } = radioPane(theme);
  const track = glass ? pane : alpha(role.main, RADIO_WASH.track);
  const behind = paintedOver([track], surroundings(theme));
  const ground = selected ? background.paper : NOTHING;
  const hover = selected ? ground : alpha(text.primary, RADIO_WASH.segmentHover);
  const [restOn, hoverOn] = selected ? [[ground], [ground]] : [behind, paintedOver([hover], behind)];
  const { ink, press } = underPointer(theme, role.main, hoverOn, alpha(role.main, RADIO_WASH.inner));
  return {
    rest: { ground, ink: inksOn(theme, restOn).text(selected ? role.main : text.secondary) },
    hover: { ground: hover, ink },
    off: disabledInk(theme, { on: restOn }),
    line: inksOn(theme, washed(unique([...restOn, ...hoverOn]), press)).line(role.main),
    halo: NOTHING,
    press,
    track,
    pane: edge,
    inner: alpha(role.main, RADIO_WASH.inner),
  };
};

const segments = remember<RadioSegmentColours>(200);

export const radioSegment = (theme: RadioTheme, request: PillRequest): RadioSegmentColours => segments(JSON.stringify(request), () => segmentOf(theme, request), theme);
