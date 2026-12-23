import { processColor } from 'react-native';

/**
 * What `Drawing.style.ts` takes from a `style`: which values CSS and the device
 * both read, for which properties, on which elements. What is not listed here
 * leaves the attribute.
 */

/** Whether CSS accepts a value. Stricter than a browser where that is shorter. */
export type Accepts = (value: string) => boolean;
/** A number as the device reads it. `REFUSED` takes out the `6.` that CSS does not. */
export const NUMBER = String.raw`[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?`;
/**
 * Refused before any reader sees it: a number ending in a dot, and a run of
 * digits long enough to freeze the colour reader.
 */
export const REFUSED = /\d\.(?!\d)|\d{17}/;

/** The white space CSS knows, and the separators of its functions. */
const W = String.raw`[\t\n\f\r ]*`;
const GAP = String.raw`[\t\n\f\r ]+`;
const COMMA = `${W},${W}`;
const whole = (pattern: string, flags?: string): RegExp => new RegExp(`^(?:${pattern})$`, flags);
const matches = (pattern: RegExp): Accepts => {
  return (value) => pattern.test(value);
};
const oneOf = (...names: string[]): Accepts => {
  return (value) => names.includes(value);
};

/** Three parts, all with commas or all without, and an alpha written the same way. */
function three(first: string, rest: string): string {
  const alpha = `${NUMBER}%?`;
  const commas = `${first}${COMMA}${rest}${COMMA}${rest}(?:${COMMA}${alpha})?`;
  const spaces = `${first}${GAP}${rest}${GAP}${rest}(?:${W}/${W}${alpha})?`;
  return `${W}(?:${commas}|${spaces})${W}`;
}
const HUE = `${NUMBER}(?:deg)?`;
const SHARE = `${NUMBER}%`;
/** A CSS colour. `burntsienna` is a name the device knows and CSS does not. */
const CSS_COLOUR = whole(
  [
    '#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})',
    '(?!burntsienna$)[a-z]+',
    String.raw`rgba?\((?:${three(NUMBER, NUMBER)}|${three(SHARE, SHARE)})\)`,
    String.raw`hsla?\(${three(HUE, SHARE)}\)`,
    String.raw`hwb\(${W}${HUE}${GAP}${SHARE}${GAP}${SHARE}(?:${W}/${W}${NUMBER}%?)?${W}\)`,
  ].join('|'),
  'i',
);
/** With the reader `react-native-svg` gives a colour to. */
const colour: Accepts = (value) => CSS_COLOUR.test(value) && processColor(value) != null;

/** `rgb()` in percentages, which the library rewrites before it reads it. */
const PERCENT =
  /^rgba?\((?:(?:100|\d{1,2}(?:\.\d+)?)%,){2}(?:100|\d{1,2}(?:\.\d+)?)%(?:,(?:1|0(?:\.\d+)?|(?:100|\d{1,2}(?:\.\d+)?)%))?\)$/;
const REFERENCE = /^url\(#[^)('"\\\s]+\)$/;
const paint: Accepts = (value) =>
  ['none', 'currentColor', 'context-fill', 'context-stroke'].includes(value) ||
  REFERENCE.test(value) ||
  (CSS_COLOUR.test(value) && PERCENT.test(value.replace(/\s/g, ''))) ||
  colour(value);

const reference: Accepts = (value) => value === 'none' || REFERENCE.test(value);

const number = matches(whole(NUMBER));
const amount = matches(whole(`${NUMBER}%?`));
const LENGTH = whole(`${NUMBER}(?:%|px|em|ex|pt|pc|mm|cm|in|rem|q)?`, 'i');
const length = matches(LENGTH);
const size: Accepts = (value) => !value.startsWith('-') && length(value);
/** A keyword, or what `rest` accepts. */
const or = (rest: Accepts, ...names: string[]): Accepts => {
  return (value) => names.includes(value) || rest(value);
};
const dashes: Accepts = or((value) => value.split(new RegExp(`${COMMA}|${GAP}`)).every(size), 'none');

/**
 * What the `transform` of CSS and of SVG both hold: no unit is written, so only
 * a zero moves, turns or skews, and no comma goes between two functions.
 */
const CALL = String.raw`(?:matrix\(${W}${NUMBER}(?:${COMMA}${NUMBER}){5}${W}\)|scale\(${W}${NUMBER}(?:${COMMA}${NUMBER})?${W}\)|(?:translate|rotate|skewX|skewY)\(${W}0${W}\))`;
const transform = matches(whole(`none|${CALL}(?:${W}${CALL})*`));

/** A font's name is text in quotes or words; a keyword of CSS is no name. */
const NAME = String.raw`(?:"[^"]*"|'[^']*'|-?[\p{L}_][\p{L}\p{N}_-]*(?: +-?[\p{L}_][\p{L}\p{N}_-]*)*)`;
const FAMILY = whole(`${NAME}(?:${COMMA}${NAME})*`, 'u');
const KEYWORD = /(?:^|,)\s*(?:inherit|initial|unset|revert|revert-layer|default)\s*(?:,|$)/i;
/** A generic family of CSS is one word: Chromium refuses a name that goes on after it. */
const GENERIC = /(?:^|,)\s*(?:serif|sans-serif|monospace|system-ui|cursive|fantasy|math|-webkit-body)\s+[^\s,]/i;
const family: Accepts = (value) => FAMILY.test(value) && !KEYWORD.test(value) && !GENERIC.test(value);

/** `normal`, or a list of quoted four-letter tags, each with what follows it. */
const tagged = (after: string): Accepts => {
  const one = String.raw`(?:"[^"\\]{4}"|'[^'\\]{4}')${after}`;
  return matches(whole(`normal|${one}(?:${COMMA}${one})*`));
};

/** Read by every element that draws. */
export const PAINTED: Record<string, Accepts> = {
  color: colour,
  fill: paint,
  fillOpacity: amount,
  fillRule: oneOf('nonzero', 'evenodd'),
  stroke: paint,
  strokeWidth: size,
  strokeOpacity: amount,
  strokeDasharray: dashes,
  strokeDashoffset: number,
  strokeLinecap: oneOf('butt', 'square', 'round'),
  strokeLinejoin: oneOf('miter', 'bevel', 'round'),
  strokeMiterlimit: (value) => number(value) && Number(value) >= 1,
  vectorEffect: oneOf('none', 'non-scaling-stroke'),
  opacity: amount,
  clipRule: oneOf('nonzero', 'evenodd'),
  clipPath: reference,
  mask: reference,
  filter: reference,
  marker: reference,
  markerStart: reference,
  markerMid: reference,
  markerEnd: reference,
  display: oneOf(
    'none',
    'inline',
    'block',
    'inline-block',
    'flex',
    'inline-flex',
    'grid',
    'inline-grid',
    'table',
    'list-item',
    'flow-root',
  ),
  transform,
};

/** Read by a group, a text and a span. */
export const FONT: Record<string, Accepts> = {
  fontStyle: oneOf('normal', 'italic', 'oblique'),
  fontWeight: or(
    (value) => number(value) && Number(value) >= 1 && Number(value) <= 1000,
    'normal',
    'bold',
    'bolder',
    'lighter',
  ),
  fontSize: or(
    size,
    'xx-small',
    'x-small',
    'small',
    'medium',
    'large',
    'x-large',
    'xx-large',
    'xxx-large',
    'smaller',
    'larger',
  ),
  fontFamily: family,
  fontFeatureSettings: tagged(String.raw`(?: (?:\d+|on|off))?`),
  fontVariationSettings: tagged(` ${NUMBER}`),
  fontVariantLigatures: oneOf('normal', 'none'),
  textAnchor: oneOf('start', 'middle', 'end'),
  textDecoration: oneOf('none', 'underline', 'overline', 'line-through', 'blink'),
  letterSpacing: or(length, 'normal'),
  wordSpacing: or(length, 'normal'),
};

/** Read by a text and a span only. `inline-size` and `kerning` are not taken: a browser drops them. */
export const PLACED: Record<string, Accepts> = {
  alignmentBaseline: oneOf(
    'baseline',
    'alphabetic',
    'ideographic',
    'middle',
    'central',
    'mathematical',
    'text-before-edge',
    'text-after-edge',
    'before-edge',
    'after-edge',
    'hanging',
  ),
  baselineShift: or(length, 'sub', 'super', 'baseline'),
};

export const STOP: Record<string, Accepts> = {
  stopColor: colour,
  stopOpacity: amount,
};
export const MASK: Record<string, Accepts> = { maskType: oneOf('alpha', 'luminance') };

const on = (tags: string, checks: Record<string, Accepts>) => ({
  tags: new Set(tags.split(' ')),
  checks,
});

const pair = (tags: string, names: string) => ({ tags: new Set(tags.split(' ')), names: new Set(names.split(' ')) });
const STROKES =
  'stroke strokeWidth strokeOpacity strokeDasharray strokeDashoffset strokeLinecap strokeLinejoin strokeMiterlimit';
const MARKERS = 'marker markerStart markerMid markerEnd';
/** What Chromium does not apply, or draws nothing by, on an element the library would still hand it to. */
const UNAPPLIED = [
  pair('svg g use text tspan image foreignObject mask clipPath', 'vectorEffect'),
  pair('svg g rect circle ellipse line text tspan textPath image foreignObject mask', 'clipRule'),
  pair('rect circle ellipse line text tspan textPath image foreignObject clipPath', 'fillRule'),
  pair('line image foreignObject clipPath', 'fill fillOpacity'),
  pair('image foreignObject clipPath', STROKES),
  pair('circle ellipse line', 'strokeLinejoin strokeMiterlimit'),
  pair('image clipPath', 'color'),
  pair('rect circle ellipse text tspan textPath image foreignObject clipPath', MARKERS),
  pair('line', 'markerMid'),
  pair('mask clipPath', 'opacity mask filter'),
  pair('mask', 'clipPath'),
  pair('tspan textPath mask', 'transform'),
  // Only where a text chunk starts, which a `<tspan>` alone does not tell.
  pair('tspan', 'textAnchor'),
];

/** What the library reads from `style`, and on which elements. The first entry found wins. */
const READS = [
  // `contents` draws what these hold; on any other element it hides it.
  on('g use tspan', { display: or(PAINTED.display as Accepts, 'contents') }),
  on(
    'svg g path rect circle ellipse line polygon polyline text tspan textPath use image foreignObject mask clipPath',
    PAINTED,
  ),
  on('svg g text tspan', FONT),
  on('text tspan', PLACED),
  on('stop', STOP),
  on('mask', MASK),
];

export function acceptsOf(tag: string, name: string): Accepts | undefined {
  if (UNAPPLIED.some(({ tags, names }) => tags.has(tag) && names.has(name))) return undefined;
  return READS.find(({ tags, checks }) => tags.has(tag) && Object.hasOwn(checks, name))?.checks[name];
}
