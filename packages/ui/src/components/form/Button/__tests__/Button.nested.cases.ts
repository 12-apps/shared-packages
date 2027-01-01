import { FAINT_ENABLED, FAR_PAIRS, type Look, MODES, NEAR_STOPS, ONE_STEP, solvedThemeFor, surfacesOf, UNFILLED } from './Button.disabled.cases';
import { NOTICE } from '../../../../tokens/notice';
import type { UiTheme } from '../../../../tokens/theme';
import { ACCORDION_ACTIONS, ACCORDION_GLASS } from '../../../layout/Accordion/Accordion.metrics';
import { CARD_TINT } from '../../RadioGroup/RadioGroup.metrics';
import { CARD_GLASS, CARD_SECTION_BACKGROUND } from '../../../layout/Card/Card.metrics';
import { SIDEBAR_GLASS } from '../../../layout/Sidebar/Sidebar.metrics';

/**
 * EVERY NESTING OF GROUNDS A BUTTON MAY STAND IN (FUT-9516): what each part paints, laid one over the other by the
 * arithmetic below. None of it asks the library what lies there (`paintedBy`, `paintedOver`), or the table would agree
 * with its mistakes.
 */

type Mode = (typeof MODES)[number];
type Rgba = readonly [red: number, green: number, blue: number, alpha: number];

const parsed = (colour: string): Rgba => {
  const hex = /^#([\da-f]{6})$/iu.exec(colour)?.[1];
  if (hex) return [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16)).concat(1) as unknown as Rgba;
  const short = /^#([\da-f]{3})$/iu.exec(colour)?.[1];
  if (short) return parsed(`#${[...short].map((digit) => digit + digit).join('')}`);
  const parts = /^rgba?\(([^)]+)\)$/u.exec(colour)?.[1]?.split(/[\s,/]+/u).filter(Boolean).map(Number) ?? [];
  const [red, green, blue, alpha = 1] = parts;
  if (red === undefined || green === undefined || blue === undefined || [red, green, blue, alpha].some(Number.isNaN)) throw new Error(`no colour: ${colour}`);
  return [red, green, blue, alpha];
};

/** `top` laid over an opaque `under`, by the plain formula of a see-through layer, in the whole steps a screen draws. */
const laid = ([red, green, blue, alpha]: Rgba, under: Rgba): Rgba => {
  const mix = (over: number, below: number): number => Math.round(over * alpha + below * (1 - alpha));
  return [mix(red, under[0]), mix(green, under[1]), mix(blue, under[2]), 1];
};

const luminance = ([red, green, blue]: Rgba): number => {
  const [r, g, b] = [red, green, blue].map((channel) => channel / 255).map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** What `ink` reads at on `under`. */
const ratio = (ink: Rgba, under: Rgba): number => {
  const [light, dark] = [luminance(laid(ink, under)), luminance(under)].sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
};

/** What `ink` reads at over `fills` laid on each of `grounds`: the lowest of them all. */
const reading = ({ ink, fills }: Look, grounds: readonly Rgba[]): number => {
  const under = fills.length > 0 ? fills.flatMap((fill) => grounds.map((ground) => laid(parsed(fill), ground))) : grounds;
  return Math.min(...under.map((each) => ratio(parsed(ink), each)));
};

/** The most any ink makes on the worst of `grounds`: what an ink reads at depends on its light alone, so the greys stand for all. */
const bestOn = (look: Look, grounds: readonly Rgba[]): number =>
  Math.max(...Array.from({ length: 256 }, (_, step) => reading({ ...look, ink: `rgb(${step}, ${step}, ${step})` }, grounds)));

/** `colour`, a six-digit hex, seen through at `share`. */
const at = (colour: string, share: number): string => `rgba(${parsed(colour).slice(0, 3).join(', ')}, ${share})`;

const onPaper = (theme: UiTheme, share: number, under: string): string => `rgb(${laid(parsed(at(theme.palette.background.paper, share)), parsed(under)).slice(0, 3).join(', ')})`;

/** The share of white MUI lays over a dark paper at rest (`overlayAlpha(1)`, written out). */
const MUI_LIFT = 0.051;

/** A section Card's black wash by itself, and by night under the white MUI lays over it, as the one layer the two make. */
const washed = (wash: string, mode: Mode): string[] => {
  if (mode === 'light') return [wash];
  const alpha = 1 - (1 - parsed(wash)[3]) * (1 - MUI_LIFT);
  const grey = (255 * MUI_LIFT) / alpha;
  return [wash, `rgba(${grey}, ${grey}, ${grey}, ${alpha})`];
};

interface Paints {
  theme: UiTheme;
  mode: Mode;
  /** What this renderer draws a gradient Card in. */
  stops: readonly string[];
}

const shares = (steps: Record<string, number>) => ({ theme }: Paints): string[] => Object.values(steps).map((share) => at(theme.palette.background.paper, share));

/** Every colour each part may show under a button. */
const PAINTS = {
  'gradient Card': ({ stops }: Paints) => stops,
  'primary Box': ({ theme }: Paints) => [theme.palette.primary.main],
  'inverse Box': ({ theme }: Paints) => [theme.palette.text.primary],
  'selected Box': ({ theme }: Paints) => [theme.palette.action.selected],
  'glass Card': shares(CARD_GLASS.backgroundAlpha),
  'section Card': ({ mode }: Paints) => Object.values(CARD_SECTION_BACKGROUND[mode]).flatMap((wash) => washed(wash, mode)),
  'glass Alert': shares({ rest: NOTICE.glass.backgroundAlpha }),
  Banner: ({ theme }: Paints) => [at(theme.palette.info.main, NOTICE.banner.wash)],
  'glass Sidebar': shares({ rest: SIDEBAR_GLASS.backgroundAlpha }),
  'glass Accordion': shares(ACCORDION_GLASS.background),
  'disabled Accordion': ({ theme }: Paints) => [theme.palette.action.disabledBackground],
  'default Accordion': ({ theme }: Paints) => [theme.palette.background.paper],
  'Accordion actions': shares({ rest: ACCORDION_ACTIONS.backgroundAlpha }),
  'bare FixedLayer': ({ mode }: Paints) => Object.values(surfacesOf(mode)),
} satisfies Record<string, (paints: Paints) => readonly string[]>;

/** What only the web draws see-through: a native Table paints through `Box`. */
const WEB_PAINTS = {
  'glass Table': shares({ rest: 0.1 }),
  'gradient Table': ({ theme }: Paints) => [at(theme.palette.primary.main, 0.05), at(theme.palette.secondary.main, 0.05)],
  'minimal Table': () => ['rgba(0, 0, 0, 0)'],
  'glass radio card': shares({ rest: CARD_TINT.glass }),
  'chosen radio card': ({ theme }: Paints) => [at(theme.palette.primary.main, CARD_TINT.compact)],
  'glass toast': ({ theme, mode }: Paints) => Object.values(surfacesOf(mode)).map((surface) => onPaper(theme, NOTICE.toastGlass.paper, surface)),
} satisfies Record<string, (paints: Paints) => readonly string[]>;

export type Layer = keyof typeof PAINTS;
export type WebLayer = Layer | keyof typeof WEB_PAINTS;

/** The kinds of ground there are: a gradient, a fill, a wash, and glass thin and thick. Each is laid in each. */
const KINDS = ['gradient Card', 'primary Box', 'selected Box', 'glass Card', 'glass Alert'] as const;
/** Every other part that paints see-through, laid in the two grounds that are no page. */
const OTHERS = ['inverse Box', 'section Card', 'Banner', 'glass Sidebar', 'glass Accordion', 'disabled Accordion', 'default Accordion', 'Accordion actions', 'bare FixedLayer'] as const;
const WEB_OTHERS = ['glass Table', 'gradient Table', 'minimal Table', 'glass radio card', 'chosen radio card', 'glass toast'] as const;
/** Held to the screen, over the page, wherever it is written; or a paper of its own, which nothing shows through. */
const PAGE_AGAIN: readonly string[] = ['bare FixedLayer', 'glass toast', 'default Accordion'];
const NO_PAGE: readonly string[] = ['gradient Card', 'primary Box', 'inverse Box'];
/** States every colour it paints, a pointer's shade included, and the label inside is calculated on those wherever it lies. */
const OWN_GROUND: readonly string[] = ['glass Alert', 'Banner'];
/** Three deep: a second glass, a wash and a fill between a ground that is no page and the button. */
const DEEP: readonly (readonly Layer[])[] = [
  ['gradient Card', 'glass Card', 'glass Alert'],
  ['gradient Card', 'glass Alert', 'glass Card'],
  ['gradient Card', 'selected Box', 'glass Card'],
  ['gradient Card', 'glass Card', 'selected Box'],
  ['gradient Card', 'glass Alert', 'primary Box'],
  ['primary Box', 'selected Box', 'glass Card'],
  ['primary Box', 'Banner', 'glass Card'],
  ['primary Box', 'glass Alert', 'gradient Card'],
  ['primary Box', 'glass Card', 'glass Card'],
  ['gradient Card', 'glass Card', 'glass Card'],
];

const inEach = <L extends string>(parts: readonly L[]): (L | Layer)[][] => (['gradient Card', 'primary Box'] as const).flatMap((outer) => parts.map((part) => [outer, part]));

/** Every nesting, the outermost ground first. */
export const NESTINGS: readonly (readonly Layer[])[] = [...KINDS.flatMap((outer) => KINDS.map((inner) => [outer, inner])), ...inEach(OTHERS), ...DEEP];
export const WEB_NESTINGS: readonly (readonly WebLayer[])[] = [...NESTINGS, ...inEach(WEB_OTHERS)];

/** `nesting` in words, the way it is read: "glass Alert in gradient Card". */
export const said = (nesting: readonly string[]): string => [...nesting].reverse().join(' in ');

/** The colours that may lie under a button at the bottom of `nesting`, on each surface of the page. */
const groundsUnder = (nesting: readonly WebLayer[], paints: Paints): Rgba[] =>
  nesting.reduce<Rgba[]>(
    (under, layer) => ({ ...PAINTS, ...WEB_PAINTS })[layer](paints).flatMap((colour) => under.map((ground) => laid(parsed(colour), ground))),
    Object.values(surfacesOf(paints.mode)).map(parsed),
  );

/** The same with what a pointer lays over a Banner, hovered and pressed: one label is held through all three. */
const groundsLit = (nesting: readonly WebLayer[], paints: Paints): Rgba[] => {
  const grounds = groundsUnder(nesting, paints);
  if (nesting.at(-1) !== 'Banner') return grounds;
  const shades = [NOTICE.hover, NOTICE.press].map((share) => at(paints.mode === 'dark' ? '#ffffff' : '#000000', share));
  return [...grounds, ...shades.flatMap((shade) => grounds.map((ground) => laid(parsed(shade), ground)))];
};

/** Two stops no ink reads on together: a gradient Card in them is the declared exception, closed by FUT-8193. */
const FAR_STOPS = { primary: '#24507a', secondary: '#c9862b' };
/** The opposite ones lie on both sides of the middle: neither white nor black reads on the two. */
export const STOPS = { near: NEAR_STOPS, far: FAR_STOPS, opposite: FAR_PAIRS[0]! };

/**
 * THE DECLARED EXCEPTIONS: the nestings where the colours that may lie under one label are so far apart that no ink at all
 * makes 4.5 on them all. A cell that leaves the list, or enters it, turns the table red.
 */
/** A glass Card's paper, at rest and lifted, and the Button's own on it: a mid blue where white falls just short on the lighter one. */
const LIFTED_GLASS = ['glass Card in Banner in primary Box', 'glass Card in glass Card in primary Box'];
/** Native draws a gradient Card in its first stop, the same blue as a primary Box. */
const NATIVE_GLASS = [...LIFTED_GLASS, 'glass Card in glass Card in gradient Card'];
/** The near stops seen through thin glass, under the thicker paper of a glass Button with a pointer on it. */
const HOVERED_GLASS = ['glass Card', 'glass Card in glass Card', 'glass Sidebar', 'glass Accordion', 'glass Table', 'glass radio card'].map((part) => `${part} in gradient Card`);
/** The far stops, bare or through a thin part, as the web draws them. FUT-8193 closes these. */
const FAR_GRADIENT = [
  ...['Banner', 'section Card', 'gradient Table', 'minimal Table', 'chosen radio card'].map((part) => `${part} in gradient Card`),
  ...HOVERED_GLASS,
  ...['gradient Card', 'primary Box', 'selected Box', 'glass Card', 'glass Alert', 'glass Alert in primary Box'].map((outer) => `gradient Card in ${outer}`),
];
export const NO_INK: Record<'web' | 'native', Record<keyof typeof STOPS, Record<Mode, readonly string[]>>> = {
  web: { near: { light: [...LIFTED_GLASS, ...HOVERED_GLASS], dark: [] }, far: { light: [...LIFTED_GLASS, ...FAR_GRADIENT], dark: FAR_GRADIENT }, opposite: { light: FAR_GRADIENT, dark: [...FAR_GRADIENT, 'Accordion actions in gradient Card'] } },
  native: { near: { light: NATIVE_GLASS, dark: [] }, far: { light: NATIVE_GLASS, dark: [] }, opposite: { light: [], dark: [] } },
};

/** The buttons drawn in every nesting at once, by test id. */
export const DRAWN = [
  { id: 'off solid', variant: 'solid', color: 'primary', disabled: true },
  ...UNFILLED.flatMap((variant) => (['primary', 'danger'] as const).flatMap((color) => [
    { id: `on ${variant} ${color}`, variant, color, disabled: false },
    { id: `off ${variant} ${color}`, variant, color, disabled: true },
  ])),
] as const;

/** Whether every ground of `nesting` is the page's own, or a see-through one on it that leaves the page's inks alone. */
const isOnPage = (nesting: readonly string[]): boolean =>
  !nesting.slice(Math.max(...PAGE_AGAIN.map((held) => nesting.lastIndexOf(held))) + 1).some((layer) => NO_PAGE.includes(layer) || OWN_GROUND.includes(layer));

/** What a cell of the table comes to. */
export interface Found {
  /** What reads wrong. */
  wrong: string[];
  /** The labels no ink at all would make 4.5 for, on every ground they may have: the nesting is one of {@link NO_INK}. */
  noInk: string[];
}

/**
 * What reads wrong at the bottom of `nesting`: a label off under 2.8 or under the best there is in every state, one on under 4.5 or, where no ink makes it, under the best there is, and one off as loud as the same one
 * on, on any one ground. On the page, and on what is see-through over it, one on has the ink it has on the bare page, which may be too faint to have a quieter one ({@link FAINT_ENABLED}).
 */
export const foundIn = (nesting: readonly WebLayer[], paints: Paints, looks: Record<string, Look>, onPage: Record<string, Look>): Found => {
  const grounds = groundsUnder(nesting, paints);
  const lit = groundsLit(nesting, paints);
  const isPage = isOnPage(nesting);
  const found: Found = { wrong: [], noInk: [] };
  for (const [id, look] of Object.entries(looks)) {
    const isOn = id.startsWith('on ');
    const low = reading(look, grounds);
    const isRead = isOn && isPage ? look.ink === onPage[id]?.ink : low >= (isOn ? 4.5 : Math.min(2.8, bestOn(look, lit)));
    if (isOn && !isPage && !isRead && bestOn(look, grounds) < 4.5) {
      found.noInk.push(`${id} ${low.toFixed(2)}`);
      const [held, best] = [reading(look, lit), bestOn(look, lit)];
      if (held < best - ONE_STEP) found.wrong.push(`${id} ${held.toFixed(2)}, where one ink reads ${best.toFixed(2)}`);
      continue;
    }
    const isFaint = isPage && FAINT_ENABLED[paints.mode].includes(`${id.slice('on '.length)} of ${paints.theme.palette.primary.main.toLowerCase()}`);
    const twin = isOn && !isFaint ? looks[id.replace('on ', 'off ')] : undefined;
    if (!isRead) found.wrong.push(`${id} ${low.toFixed(2)}`);
    if (twin && grounds.some((ground) => reading(twin, [ground]) >= reading(look, [ground]))) found.wrong.push(`${id} is no louder than off`);
  }
  return found;
};

export const themeOf = (mode: Mode, stops: keyof typeof STOPS): UiTheme => solvedThemeFor(mode, STOPS[stops]);
