import { background } from '../../../layout/Box/box-colors';
import { resolveContrast, type UiContrastOptions } from '../../../../tokens/contrast.core';
import { dialogPaper } from '../../../../tokens/dialog-paper';
import { paintedOver } from '../../../../tokens/hold-contrast';
import { raisedEdgeColor } from '../../../../tokens/raised-paper.core';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { heldTheme } from '../../../../tokens/__tests__/held-theme';
import { bestWorst, BRANDS, type Look, MODES, ONE_STEP, readingsAcross } from './Button.disabled.cases';

/**
 * WHAT A BUTTON THAT IS ON PAINTS, AGAINST THE NUMBER ITS THEME DECLARES (FUT-8231): every variant, colour and state, in
 * every place, on either renderer. The ground of each place is stated here and is not asked of the library.
 */

export const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
export const VARIANTS = ['solid', 'gradient', 'glass', 'outline', 'ghost', 'text'] as const;
export const PLACES = ['page', 'primary Box', 'danger Box', 'inverse Box', 'soft-danger Box', 'selected Box', 'gradient Card'] as const;
export type Place = (typeof PLACES)[number];

interface Case {
  name: string;
  theme: UiTheme & { contrast?: UiContrastOptions };
}

const SURFACES = {
  light: { page: '#fbf8f4', paper: '#ffffff', raised: '#ffffff', sunken: '#efe9e0' },
  dark: { page: '#141210', paper: '#1b1816', raised: '#23201d', sunken: '#0c0b0a' },
} as const;

/** A host's night in olive and orange, where the outline of a dialog read 3.18. */
const OLIVE = { primary: 'rgb(240,138,57)', secondary: '#ed7b1f', background: { default: '#1c231b', paper: '#283127' } };
/** The stops of a gradient in one family: an ink reads on both. */
const NEAR = { primary: '#24507a', secondary: '#5a2a6b' };

const themesAt = (contrast: UiContrastOptions): Case[] => [
  ...MODES.flatMap((mode) => {
    const { page, paper, raised, sunken } = SURFACES[mode];
    const uiSurfaces = { raised, sunken };
    const base = { default: page, paper };
    return [
      { name: `stock ${mode}`, theme: { ...createUiTheme({ mode }), contrast } },
      ...[...BRANDS, NEAR].map((brand) => ({ name: `${brand.primary} ${mode}`, theme: { ...createUiTheme({ mode, palette: { ...brand, background: base } }), uiSurfaces, contrast } })),
      { name: `solved ${mode}`, theme: { ...heldTheme({ contrast, mode, palette: { ...BRANDS[0], background: base } }), uiSurfaces } },
    ];
  }),
  { name: 'olive dark', theme: { ...createUiTheme({ mode: 'dark', palette: OLIVE }), contrast } },
];

export const DECLARED = [
  { declared: 4.5, cases: themesAt({}) },
  { declared: 5.5, cases: themesAt({ text: 5.5 }) },
  { declared: 7, cases: themesAt({ text: 7 }) },
  // A word and an edge each have a number of their own.
  { declared: '7 and 4.5 for an edge', cases: themesAt({ text: 7, nonText: 4.5 }) },
];

/**
 * The stops a brand gradient paints and the least its label reads at, as a theme that asks for the default number has them:
 * the stock pair, and three whose two colours are so far apart that no one ink reads on both as typed.
 */
const GRADIENTS = [
  { mode: 'light', typed: undefined, primary: ['#6366F1', '#8B5CF6', 4.69], secondary: ['#8B5CF6', 'rgb(105, 108, 241)', 4.5] },
  { mode: 'dark', typed: undefined, primary: ['#818CF8', '#A78BFA', 6.17], secondary: ['#A78BFA', '#818CF8', 6.17] },
  ...MODES.flatMap((mode) => [
    { mode, typed: { primary: '#24507a', secondary: '#c9862b' }, primary: ['#24507a', 'rgb(160, 107, 34)', 4.54], secondary: ['rgb(160, 107, 34)', '#24507a', 4.54] },
    { mode, typed: { primary: '#b3135e', secondary: '#0f9d8a' }, primary: ['#b3135e', 'rgb(12, 131, 115)', 4.65], secondary: ['#0f9d8a', 'rgb(200, 85, 139)', 4.65] },
    { mode, typed: { primary: '#ffe45c', secondary: '#101010' }, primary: ['rgb(132, 118, 47)', '#101010', 4.54], secondary: ['#101010', 'rgb(132, 118, 47)', 4.54] },
  ] as const),
] as const;

export const BRAND_GRADIENTS = GRADIENTS.flatMap(({ mode, typed, ...painted }) => [4.5, 7].flatMap((text) => (['primary', 'secondary'] as const).map((color) => {
  const [from, to, reads] = painted[color];
  return { name: `${color} of ${typed?.primary ?? 'stock'} ${mode} at ${text}`, theme: { ...createUiTheme({ mode, palette: typed }), contrast: { text } }, color, stops: [from, to], reads };
})));

/** Every surface of the page a button may be laid on: its paper, one raised on it, and by night a dialog's. */
const surfacesOf = (theme: UiTheme): string[] => {
  const { default: page, paper } = theme.palette.background;
  const raised = theme.uiSurfaces?.raised ?? paper;
  return [...new Set([page, paper, raised, ...(theme.mode === 'dark' ? [raisedEdgeColor(paper, 1), dialogPaper(theme)] : [])])];
};

/** What lies under a button in `place`. `stops` is what the renderer draws a gradient in. */
export const groundsIn = (place: Place, theme: UiTheme, stops: readonly string[]): readonly string[] => {
  const { palette } = theme;
  const surfaces = surfacesOf(theme);
  const under: Record<Place, () => readonly string[]> = {
    page: () => surfaces,
    'primary Box': () => [palette.primary.main],
    'danger Box': () => [palette.danger.main],
    'inverse Box': () => paintedOver([palette.text.primary], surfaces),
    'soft-danger Box': () => paintedOver([background(theme, 'soft-danger')], surfaces),
    'selected Box': () => paintedOver([palette.action.selected], surfaces),
    'gradient Card': () => stops,
  };
  return under[place]();
};

/** One colour a button draws: its word, or the line round it, over the fills it lays under that. */
export interface Drawn extends Look {
  state: 'rest' | 'hovered' | 'pressed' | 'active';
  part: 'word' | 'edge';
}

/** The number `part` is held at; a brand's fill is painted as typed, so its word is asked for the theme's number for a brand. */
const numberOf = (theme: Case['theme'], { part }: Drawn): number => resolveContrast(theme.contrast)[part === 'word' ? 'text' : 'nonText'];

/** The ratio an ink on `each` ground could make: one colour for all of them. */
const reachable = ({ part, fills }: Drawn, grounds: readonly string[], min: number): number => {
  if (part !== 'edge' || fills.length === 0) return bestWorst(fills, grounds);
  // A line is seen against what lies around it, its own row; against the fill it encloses too, wherever one colour makes the number on both.
  const both = bestWorst([], [...grounds, ...paintedOver(fills, grounds)]);
  return both < min ? 0 : both;
};

const isLost = (ratio: number, min: number, drawn: Drawn, grounds: readonly string[]): boolean => ratio < min && ratio < reachable(drawn, grounds, min) - ONE_STEP;

/** The pairs among `drawn` that read under their number where another ink would not, in words. */
export const lostIn = (name: string, theme: Case['theme'], drawn: readonly Drawn[], grounds: readonly string[]): string[] =>
  drawn.flatMap((each) => {
    const min = numberOf(theme, each);
    const ratio = readingsAcross(each.ink, each.fills, grounds).low;
    const said = `${name} ${each.state} ${each.part}${each.part === 'edge' && each.fills.length > 0 ? ' on its fill' : ''}`;
    return isLost(ratio, min, each, grounds) ? [`${said} ${ratio.toFixed(2)} (${each.ink})`] : [];
  });

const SOFT = ['soft-success', 'soft-warning', 'soft-danger', 'soft-info'] as const;

/** What a button may end on in `place`: {@link groundsIn}, and, where nothing tells it what it stands on, each soft tint too. */
export const endsOn = (place: Place, theme: UiTheme, stops: readonly string[]): readonly string[] => [
  ...groundsIn(place, theme, stops),
  ...(place === 'page' ? SOFT.map((bg) => background(theme, bg)) : []),
];

/** What shows where a button ends: its fill, and the line round it where there is one. */
export type Ends = readonly (string | undefined)[];

/** The grounds on which `now` shows where a button ends less than `before` did, and under the theme's number: each is asked alone. */
export const endsLost = (theme: Case['theme'], now: Ends, before: Ends, grounds: readonly string[]): string[] =>
  grounds.flatMap((ground) => {
    const [is = 0, was = 0] = [now, before].map((marks) => Math.max(...marks.map((ink) => (ink ? readingsAcross(ink, [], [ground]).low : 0))));
    return is < resolveContrast(theme.contrast).nonText && is < was - 0.01 ? [`${was.toFixed(2)} > ${is.toFixed(2)} on ${ground}`] : [];
  });
