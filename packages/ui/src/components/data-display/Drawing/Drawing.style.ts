import { processColor } from 'react-native';
import type { XmlAST } from 'react-native-svg';

/**
 * A browser draws what an element's `style` declares over its attribute, and
 * `react-native-svg` the other way round. So the attribute goes, but only when
 * the library reads that property from a `style` for that element, CSS accepts
 * the value and the device can read it. In every other case the element is left
 * as it was: refusing a rare good value costs less than taking a bad one.
 */

/** Whether CSS accepts a value. Stricter than a browser where that is shorter. */
type Accepts = (value: string) => boolean;
/** What the device's rules make of one value, or `undefined` if they drop it. */
type Ruled = (name: string, value: string, tag: string) => unknown;

/** A number as the device reads it. `REFUSED` takes out the `6.` that CSS does not. */
export const NUMBER = String.raw`[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?`;
/**
 * Refused before any reader sees it: a number ending in a dot, and a run of
 * digits long enough to freeze the colour reader.
 */
const REFUSED = /\d\.(?!\d)|\d{17}/;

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
const family: Accepts = (value) => FAMILY.test(value) && !KEYWORD.test(value);

/** `normal`, or a list of quoted four-letter tags, each with what follows it. */
const tagged = (after: string): Accepts => {
  const one = String.raw`(?:"[^"\\]{4}"|'[^'\\]{4}')${after}`;
  return matches(whole(`normal|${one}(?:${COMMA}${one})*`));
};

/** Read by every element that draws. */
const PAINTED: Record<string, Accepts> = {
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
const FONT: Record<string, Accepts> = {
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
const PLACED: Record<string, Accepts> = {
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

const STOP: Record<string, Accepts> = {
  stopColor: colour,
  stopOpacity: amount,
};
const MASK: Record<string, Accepts> = { maskType: oneOf('alpha', 'luminance') };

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

function acceptsOf(tag: string, name: string): Accepts | undefined {
  if (UNAPPLIED.some(({ tags, names }) => tags.has(tag) && names.has(name))) return undefined;
  return READS.find(({ tags, checks }) => tags.has(tag) && Object.hasOwn(checks, name))?.checks[name];
}

/** A value without CSS's `!important`, which the device reads as part of it. */
export function unimportant(value: string): string {
  const mark = value.lastIndexOf('!');
  const marked =
    mark !== -1 &&
    value
      .slice(mark + 1)
      .trim()
      .toLowerCase() === 'important';
  return marked ? value.slice(0, mark).trimEnd() : value;
}

interface Declaration {
  /** In lower case, as CSS matches it. */
  name: string;
  value: string;
  /** Written in another case, which the parser keys apart. */
  cased: boolean;
  important: boolean;
}

/** A `style` cut as the parser does it. */
function declarations(styles: string): Declaration[] {
  return styles.split(';').map((declaration) => {
    const [property = '', value = '', ...more] = declaration.split(':');
    const written = property.trim();
    const name = written.toLowerCase();
    const bare = unimportant(value.trim());
    // A second colon is one CSS refuses, and the parser cuts the value at it.
    return { name, value: more.length > 0 ? '' : bare, cased: written !== name, important: bare !== value.trim() };
  });
}

/** The other names that set a property: shorthands, and the long name of `text-decoration`. */
const ALSO_SET = new Map([
  ['all', /./],
  ['font', /^font-/],
  ['font-variant', /^font-variant-/],
  ['marker', /^marker-/],
  ['vertical-align', /^(?:alignment-baseline|baseline-shift)$/],
  ['text-decoration-line', /^text-decoration$/],
]);

function sets(other: string, name: string): boolean {
  // An old prefixed spelling is an alias.
  const plain = other.replace(/^-(?:webkit|moz)-/, '');
  return plain === name || (ALSO_SET.get(plain)?.test(name) ?? false);
}

/**
 * What may be drawn over an attribute: the last declaration, and nothing where
 * which one CSS chooses is in doubt.
 */
function certain(all: Declaration[], name: string): string[] {
  const touches = all.filter((one) => sets(one.name, name));
  const several = touches.length > 1;
  const doubt = touches.some((one) => one.name !== name || one.cased || (several && one.important));
  return doubt ? [] : touches.slice(-1).map((one) => one.value);
}

/** Beside an attribute, the one certain declaration; with none, each one written in the name's own case. */
function candidates(all: Declaration[], name: string, beside: boolean): string[] {
  if (beside) return certain(all, name);
  return all.filter((one) => one.name === name && !one.cased).map((one) => one.value);
}

/** Painted with nothing when the library cannot read the value, so an earlier colour it can read loses nothing. */
const PAINTS = new Set(['fill', 'stroke', 'stopColor']);

/** The last of these both CSS and the device take. */
function lastRead(values: string[], accepts: Accepts, ruled: (value: string) => unknown): unknown {
  for (let at = values.length - 1; at >= 0; at -= 1) {
    const value = values[at] as string;
    if (!value || REFUSED.test(value) || !accepts(value)) continue;
    const next = ruled(value);
    if (next !== undefined) return next;
  }
  return undefined;
}

/**
 * A `style` this reading would cut or trim where a browser does not: a comment,
 * an escape, a `;` inside quotes or brackets, or white space CSS does not know.
 */
const unsplittable = (styles: string): boolean =>
  /[^\S\t\n\f\r ]/.test(styles) ||
  /["'()[\]{}\\]|\/\*/.test(styles.replace(/"[^";]*"|'[^';]*'|\((?:[^();'"]|"[^";]*"|'[^';]*')*\)/g, ''));

export function styleWins({ props, styles, tag }: XmlAST, ruled: Ruled): void {
  const style = props.style as Record<string, unknown> | undefined;
  if (style === undefined || styles === undefined || unsplittable(styles)) return;
  const attributes = props as Record<string, unknown>;
  const all = declarations(styles);
  for (const written of new Set(all.map((one) => one.name))) {
    const name = written.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
    const accepts = acceptsOf(tag, name);
    const beside = name in attributes;
    // With no attribute, every other declaration stays the library's to read, as it parsed it.
    if (!accepts || (!beside && !PAINTS.has(name))) continue;
    const values = candidates(all, written, beside);
    const winner = lastRead(values, accepts, (value) => ruled(name, value, tag));
    if (winner === undefined) continue;
    style[name] = winner;
    delete attributes[name];
  }
  // The library's parser has no `none`, and no transform is what it means.
  if (style.transform === 'none') delete style.transform;
}
