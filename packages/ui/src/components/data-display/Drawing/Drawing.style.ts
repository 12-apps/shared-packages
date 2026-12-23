import type { XmlAST } from 'react-native-svg';

import { acceptsOf, FONT, MASK, PAINTED, PLACED, REFUSED, STOP } from './Drawing.checks';
import type { Accepts } from './Drawing.checks';

/**
 * A browser draws what an element's `style` declares over its attribute, and
 * `react-native-svg` the other way round. So the attribute goes, but only when
 * the library reads that property from a `style` for that element, CSS accepts
 * the value, the device can read it and nothing else in the document changes
 * what CSS does with it. An attribute is deleted in one place, `styleWins`, and
 * whatever is not known to be safe there leaves the element as it was: refusing
 * a rare good value costs less than taking a bad one.
 */

/** What the device's rules make of one value, or `undefined` if they drop it. */
type Ruled = (name: string, value: string, tag: string) => unknown;

/** A value without CSS's `!important`, which the device reads as part of it. */
function unimportant(value: string): string {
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

const camel = (name: string): string => name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

/** The properties this reader weighs, and the shorthands `sets` knows. */
const WEIGHED = new Set(
  [PAINTED, FONT, PLACED, STOP, MASK].flatMap(Object.keys).concat([...ALSO_SET.keys()].map(camel)),
);
/**
 * Declarations that change nothing CSS draws for a weighed property. Any other
 * name, `transform-origin` or `visibility` or one not written yet, keeps the
 * attribute.
 */
const INERT = new Set([
  '', // What follows the last `;`.
  'line-height', // SVG text is one line.
  'font-stretch', // The shape of the letters only.
  'paint-order', // Which paint goes on top, not which paint it is.
  'enable-background', // No browser reads it.
  'shape-rendering', // A hint for smoothing edges.
  'text-rendering', // The same, for letters.
  'color-interpolation', // How a gradient blends, not its colours.
]);
/** A custom property is read through `var()`, which is refused; Inkscape's own are read by no browser. */
const PRIVATE = /^(?:--|-inkscape-)/;

function known(name: string): boolean {
  return INERT.has(name) || PRIVATE.test(name) || WEIGHED.has(camel(name.replace(/^-(?:webkit|moz)-/, '')));
}

/** What the rest of the document says about an element. */
export interface Around {
  /** Each id and the tag that holds it first, as a browser finds it. */
  ids: ReadonlyMap<string, string>;
  /** Inside a `<marker>`, the only place a context paint has something to copy. */
  marked: boolean;
  /** A stylesheet, which this reader does not read, may set anything. */
  sheet: boolean;
  /** `visibility` is written somewhere: inherited, it hides what `display` shows. */
  hidden: boolean;
  /** `direction` is written somewhere: inherited, it turns `text-anchor` round. */
  directed: boolean;
}

/** What a `url()` must name for each property. */
const PAINT_SERVER = ['linearGradient', 'radialGradient', 'pattern'];
const TARGETS: Record<string, string[]> = {
  fill: PAINT_SERVER,
  stroke: PAINT_SERVER,
  clipPath: ['clipPath'],
  mask: ['mask'],
  filter: ['filter'],
  marker: ['marker'],
  markerStart: ['marker'],
  markerMid: ['marker'],
  markerEnd: ['marker'],
};

/** A paint or reference with nothing to point at is black on Android and empty on the web. */
function resolves(name: string, value: string, { ids, marked }: Around): boolean {
  if (value.startsWith('context-')) return marked;
  if (!value.startsWith('url(')) return true;
  return TARGETS[name]?.includes(ids.get(value.slice(5, -1)) ?? '') ?? false;
}

/** Whether anything outside the value and its own property forbids deleting the attribute. */
function doubted(all: Declaration[], name: string, around: Around): boolean {
  return (
    around.sheet ||
    (name === 'display' && around.hidden) ||
    (name === 'textAnchor' && around.directed) ||
    !all.every((one) => known(one.name))
  );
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
  // A comment or an escape can open or close a quote, so they are looked for first.
  /[^\S\t\n\f\r ]|\\|\/\*/.test(styles) ||
  /["'()[\]{}]/.test(styles.replace(/"[^";]*"|'[^';]*'|\((?:[^();'"]|"[^";]*"|'[^';]*')*\)/g, ''));

/** Whether CSS accepts this value of the property on the element, and the device can read it. */
function takes(tag: string, name: string, value: string): boolean {
  return !REFUSED.test(value) && (acceptsOf(tag, name)?.(value) ?? false);
}

/**
 * Strips `!important`, which the device reads as part of a value, where the value
 * is one this reader takes and the mark ends its declaration.
 */
export function unmark({ props, styles, tag }: XmlAST): void {
  const style = props.style as Record<string, unknown> | undefined;
  if (style === undefined || styles === undefined || unsplittable(styles)) return;
  // The last declaration of a name, as it is written, is the one the parser kept.
  const kept = new Map(declarations(styles).flatMap((one) => (one.cased ? [] : [[one.name, one] as const])));
  for (const { name, value, important } of kept.values()) {
    const key = camel(name);
    if (important && typeof style[key] === 'string' && takes(tag, key, value)) style[key] = value;
  }
}

export function styleWins({ props, styles, tag }: XmlAST, ruled: Ruled, around: Around): void {
  const style = props.style as Record<string, unknown> | undefined;
  if (style === undefined || styles === undefined || unsplittable(styles)) return;
  const attributes = props as Record<string, unknown>;
  const all = declarations(styles);
  for (const written of new Set(all.map((one) => one.name))) {
    const name = camel(written);
    const accepts = acceptsOf(tag, name);
    const beside = name in attributes;
    // With no attribute, every other declaration stays the library's to read, as it parsed it.
    if (!accepts || (beside ? doubted(all, name, around) : !PAINTS.has(name))) continue;
    const values = candidates(all, written, beside);
    const safe = (value: string): boolean => accepts(value) && (!beside || resolves(name, value, around));
    const winner = lastRead(values, safe, (value) => ruled(name, value, tag));
    if (winner === undefined) continue;
    style[name] = winner;
    delete attributes[name];
  }
  // The library's parser has no `none`, and no transform is what it means.
  if (style.transform === 'none') delete style.transform;
}
