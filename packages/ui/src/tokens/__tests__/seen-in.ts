import { decomposeColor } from '../color';
import { exactSeen } from './measure';

type Rgb = readonly [number, number, number];

/** A colour as a renderer writes it, with its alpha. `transparent` paints nothing. */
const read = (color: string): { rgb: Rgb; alpha: number } => {
  if (!color || color === 'transparent') return { rgb: [0, 0, 0], alpha: 0 };
  const { values } = decomposeColor(color);
  return { rgb: [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0], alpha: values[3] ?? 1 };
};

const mix = (under: Rgb, over: Rgb, share: number): Rgb => [0, 1, 2].map((i) => (over[i] ?? 0) * share + (under[i] ?? 0) * (1 - share)) as unknown as Rgb;
const over = (ground: Rgb, color: string): Rgb => {
  const { rgb, alpha } = read(color);
  return mix(ground, rgb, alpha);
};
const write = (rgb: Rgb): string => `rgb(${rgb.join(', ')})`;
/** The ratio of a pair as it is calculated, or as a screen paints it in whole steps of 256: half a step is no defect. */
const ratioOf = ({ ink, ground }: Pair): number =>
  Math.max(exactSeen(write(ink), write(ground)), exactSeen(write(ink.map(Math.round) as unknown as Rgb), write(ground.map(Math.round) as unknown as Rgb)));

/** `color`, or what the variable it names is set to there. */
const resolved = (style: CSSStyleDeclaration, color: string): string => {
  const [, name] = /^var\((--[\w-]+)/.exec(color) ?? [];
  return name ? style.getPropertyValue(name).trim() : color;
};

/** Every colour named in a gradient; none where there is no gradient. */
const stopsIn = (image: string): string[] => (image.includes('gradient(') ? (image.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi) ?? []) : []);

/** What `element` itself is painted in: the stops of its gradient, or its fill. */
export const paintsOf = (element: Element): string[] => {
  const style = getComputedStyle(element);
  const stops = stopsIn(style.backgroundImage);
  return stops.length > 0 ? stops : [resolved(style, style.backgroundColor)];
};

interface Pair {
  ink: Rgb;
  ground: Rgb;
}

/** What `chain` (outermost first) ends in, over one backdrop: a faded element is faded whole, ground and words together. */
const painted = (chain: readonly Element[], backdrop: Rgb, inkOf: (style: CSSStyleDeclaration) => string): Pair[] => {
  const [element, ...inner] = chain;
  if (!element) return [];
  const style = getComputedStyle(element);
  const flat = over(backdrop, resolved(style, style.backgroundColor));
  const stops = stopsIn(style.backgroundImage);
  const grounds = stops.length > 0 ? stops.map((stop) => over(flat, stop)) : [flat];
  const opacity = style.opacity === '' ? 1 : Number(style.opacity);
  return grounds
    .flatMap((ground) => (inner.length > 0 ? painted(inner, ground, inkOf) : [{ ground, ink: over(ground, resolved(style, inkOf(style))) }]))
    .map(({ ink, ground }) => ({ ink: mix(backdrop, ink, opacity), ground: mix(backdrop, ground, opacity) }));
};

const chainTo = (element: Element): Element[] => {
  const chain: Element[] = [];
  for (let node: Element | null = element; node && node !== document.documentElement; node = node.parentElement) chain.unshift(node);
  return chain.filter((node) => node !== document.body);
};

/** What `element` shows behind its words over each of `pages`, each stop of a gradient on its own. */
export const groundsSeen = (element: Element, pages: readonly string[]): string[] =>
  pages.flatMap((page) => painted(chainTo(element), read(page).rgb, () => '#000')).map(({ ground }) => write(ground));

/**
 * The lowest ratio a reader sees `element` at, over each of `pages`: every ground and every opacity from the document's
 * root down to it laid in turn, the stops of a gradient each on its own. `inkOf` names the colour measured: the words
 * unless said, or a mark's fill or border.
 */
export const seenIn = (element: Element, pages: readonly string[], inkOf: (style: CSSStyleDeclaration) => string = ({ color }) => color): number => {
  return Math.min(...pages.flatMap((page) => painted(chainTo(element), read(page).rgb, inkOf)).map(ratioOf));
};
