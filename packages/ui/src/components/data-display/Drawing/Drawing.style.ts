import { processColor } from 'react-native';
import type { XmlAST } from 'react-native-svg';

/**
 * A browser draws what an element's `style` declares over its attribute, and
 * `react-native-svg` the other way round. So the attribute goes, but only for a
 * property listed here: one the library reads from `style` for that element,
 * declared with a value the device can read. Anything else keeps its attribute.
 */

type Readable = (value: string) => boolean;
/** What the device's rules make of one value, or `undefined` if they drop it. */
type Ruled = (name: string, value: string, tag: string) => unknown;

const oneOf = (...names: string[]): Readable => {
  return (value) => names.includes(value);
};

/** For a property the device's rules already drop when they cannot read it. */
const ruledAlready: Readable = () => true;

/** The reader `react-native-svg` gives a colour to. */
const colour: Readable = (value) => processColor(value) != null;

/** `rgb()` in percentages, which the library rewrites before it reads it. */
const PERCENT =
  /^rgba?\((?:(?:100|\d{1,2}(?:\.\d+)?)%,){2}(?:100|\d{1,2}(?:\.\d+)?)%(?:,(?:1|0(?:\.\d+)?|(?:100|\d{1,2}(?:\.\d+)?)%))?\)$/;
const REFERENCE = /^url\(#[^)'"]+\)$/;
const paint: Readable = (value) =>
  ['none', 'currentColor', 'context-fill', 'context-stroke'].includes(value) ||
  REFERENCE.test(value) ||
  PERCENT.test(value.replace(/\s/g, '')) ||
  colour(value);

const reference: Readable = (value) => value === 'none' || REFERENCE.test(value);

const NUMBER = String.raw`[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?`;
const PLAIN_NUMBER = new RegExp(`^${NUMBER}$`);
const AMOUNT = new RegExp(`^${NUMBER}%?$`);
const number: Readable = (value) => PLAIN_NUMBER.test(value);
const amount: Readable = (value) => AMOUNT.test(value);

/** One function of an SVG `transform`, and how many numbers it takes. */
const CALL = /\s*(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^()]*)\)[\s,]*/y;
const TAKES = new Map([
  ['matrix', [6]],
  ['translate', [1, 2]],
  ['scale', [1, 2]],
  ['rotate', [1, 3]],
  ['skewX', [1]],
  ['skewY', [1]],
]);

/** One function with as many numbers as it takes, one comma at most between two. */
function readsCall(name: string, inside: string): boolean {
  const written = inside.trim();
  if (/^,|,$|,\s*,/.test(written)) return false;
  const numbers = written.split(/[\s,]+/);
  return TAKES.get(name)?.includes(numbers.length) === true && numbers.every(number);
}

/** `transform` as SVG writes it. CSS's units (`10px`, `45deg`) are not read on a device. */
const transform: Readable = (value) => {
  if (value === 'none') return true;
  CALL.lastIndex = 0;
  while (CALL.lastIndex < value.length) {
    const [, name = '', inside = ''] = CALL.exec(value) ?? [];
    if (!readsCall(name, inside)) return false;
  }
  return true;
};

/** A keyword or a variable, which the device would take for a font's name or a setting. */
const UNRESOLVED = /^(?:inherit|initial|unset|revert|revert-layer)$|var\(/i;
const words: Readable = (value) => !UNRESOLVED.test(value);

/** Read by every element that draws. */
const PAINTED: Record<string, Readable> = {
  color: colour,
  fill: paint,
  fillOpacity: amount,
  fillRule: oneOf('nonzero', 'evenodd'),
  stroke: paint,
  strokeWidth: ruledAlready,
  strokeOpacity: amount,
  strokeDasharray: ruledAlready,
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
    'contents',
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
const FONT: Record<string, Readable> = {
  fontStyle: ruledAlready,
  fontWeight: ruledAlready,
  fontSize: ruledAlready,
  fontFamily: words,
  fontFeatureSettings: words,
  fontVariationSettings: words,
  fontVariantLigatures: ruledAlready,
  textAnchor: ruledAlready,
  textDecoration: ruledAlready,
  letterSpacing: ruledAlready,
  wordSpacing: ruledAlready,
  kerning: ruledAlready,
};

/** Read by a text and a span only. */
const PLACED: Record<string, Readable> = {
  alignmentBaseline: ruledAlready,
  baselineShift: ruledAlready,
  inlineSize: ruledAlready,
};

const STOP: Record<string, Readable> = { stopColor: colour, stopOpacity: amount };
const MASK: Record<string, Readable> = { maskType: oneOf('alpha', 'luminance') };

const on = (tags: string, checks: Record<string, Readable>) => ({ tags: new Set(tags.split(' ')), checks });

/** What the library reads from `style`, and on which elements. */
const READS = [
  on('svg g path rect circle ellipse line polygon polyline text tspan textPath use image foreignObject mask clipPath', PAINTED),
  on('svg g text tspan', FONT),
  on('text tspan', PLACED),
  on('stop', STOP),
  on('mask', MASK),
];

const readerOf = (tag: string, name: string): Readable | undefined =>
  READS.find(({ tags, checks }) => tags.has(tag) && Object.hasOwn(checks, name))?.checks[name];

/** A value without CSS's `!important`, which the device reads as part of it. */
export function unimportant(value: string): string {
  const mark = value.lastIndexOf('!');
  const marked = mark !== -1 && value.slice(mark + 1).trim().toLowerCase() === 'important';
  return marked ? value.slice(0, mark).trimEnd() : value;
}

/**
 * The values a `style` gives each property it writes as CSS does (`font-size`,
 * never `fontSize`), in the order written, keyed and cut as the parser does it.
 */
function declared(styles: string): Map<string, string[]> {
  const all = new Map<string, string[]>();
  for (const declaration of styles.split(';')) {
    const [property = '', value = ''] = declaration.split(':');
    const written = property.trim();
    if (written === '' || written !== written.toLowerCase()) continue;
    const name = written.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
    const values = all.get(name) ?? [];
    values.push(unimportant(value.trim()));
    all.set(name, values);
  }
  return all;
}

/** The last value the device can read: an earlier one stands when a later cannot be, as in CSS. */
function lastRead(values: string[], readable: Readable, read: (value: string) => unknown): unknown {
  for (let at = values.length - 1; at >= 0; at -= 1) {
    const value = values[at] ? read(values[at] as string) : undefined;
    if (value !== undefined && readable(String(value))) return value;
  }
  return undefined;
}

export function styleWins({ props, styles, tag }: XmlAST, ruled: Ruled): void {
  const style = props.style as Record<string, unknown> | undefined;
  if (style === undefined || styles === undefined) return;
  const attributes = props as Record<string, unknown>;
  for (const [name, values] of declared(styles)) {
    const readable = readerOf(tag, name);
    const winner = readable && lastRead(values, readable, (value) => ruled(name, value, tag));
    if (winner !== undefined) {
      style[name] = winner;
      delete attributes[name];
      // The library's parser has no `none`, and no transform is what it means.
      if (name === 'transform' && winner === 'none') delete style[name];
    } else if (readable || Object.hasOwn(attributes, name)) {
      delete style[name];
    }
  }
}
