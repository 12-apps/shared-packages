import type { XmlAST } from 'react-native-svg';

import { acceptsOf, FONT, MASK, PAINTED, PLACED, REFUSED, STOP } from './Drawing.checks';
import type { Accepts } from './Drawing.checks';

/**
 * A browser draws what an element's `style` declares over its attribute, and
 * `react-native-svg` the other way round. So the attribute goes, but only for a
 * plain value: a number or `px`, a colour, a keyword. No `url()`, no context
 * paint, no unit or size keyword a device reads at another size, and nothing in
 * a `style` with an `&` or a bracket, or in a document that may change what the
 * property means. An attribute is deleted in one place, `styleWins`, and
 * whatever is not known to be safe there leaves the element as it was: refusing
 * a good value costs less than taking a bad one.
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

/** What may change the meaning of a property from outside its `style`. */
export interface Around {
  /** A stylesheet, which this reader does not read, may set anything. */
  sheet: boolean;
  /** `visibility` is written somewhere: inherited, it hides what `display` shows. */
  hidden: boolean;
  /** `direction`, `dir`, `writing-mode` or `unicode-bidi` somewhere: any turns `text-anchor` round. */
  directed: boolean;
  /** A `font` attribute, `xml:space` or `writing-mode` somewhere: each is read with a text's properties. */
  reshaped: boolean;
  /** The element has `transform-origin` or `transform-box`, which a device does not read for a `style`. */
  pivoted: boolean;
}

const TEXT = new Set([FONT, PLACED].flatMap(Object.keys));

/** Whether anything outside the value and its own property forbids taking it. */
function doubted(all: Declaration[], name: string, around: Around): boolean {
  return (
    around.sheet ||
    (name === 'display' && around.hidden) ||
    (name === 'textAnchor' && around.directed) ||
    (TEXT.has(name) && around.reshaped) ||
    (name === 'transform' && around.pivoted) ||
    !all.every((one) => known(one.name))
  );
}

/**
 * What may be drawn over an attribute: the last declaration, and nothing where
 * which one CSS chooses is in doubt.
 */
function certain(all: Declaration[], name: string): Declaration | undefined {
  const touches = all.filter((one) => sets(one.name, name));
  const several = touches.length > 1;
  const doubt = touches.some((one) => one.name !== name || one.cased || (several && one.important));
  return doubt ? undefined : touches[touches.length - 1];
}

/** Painted with nothing when the library cannot read the value, so an earlier colour it can read loses nothing. */
const PAINTS = new Set(['fill', 'stroke', 'stopColor']);

/** CSS applies these whatever was declared before, so no earlier value stands in for one. */
const FINAL = /^(?:inherit|initial|unset|revert|revert-layer|currentcolor)$/i;

/**
 * CSS applies these too and paints nothing: a `var()` with no fall-back or with
 * `none` (a value set for it is not read), and a colour whose alpha is a zero
 * after a `/`.
 */
const CLEAR =
  /^(?:var\(\s*--[^\s,()]+\s*(?:,\s*none\s*)?\)|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(\s*[^\s,/()]+(?:\s+[^\s,/()]+){2,3}\s*\/\s*(?:0*\.)?0+%?\s*\))$/i;

/** `none`, in any letter case or after a reference: a paint only where the property has it. */
const NONE = /^(?:url\([^()]*\)\s+)?none$/i;

const final = (value: string, accepts: Accepts): boolean =>
  FINAL.test(value) || CLEAR.test(value) || (NONE.test(value) && accepts('none'));

/** A paint or a reference the document has to serve, which a device may not be able to. */
const SERVED = /^(?:url\(|context-)/;

/**
 * The last of these both CSS and the device take. A reference or a context
 * paint only as the very last: one the document does not serve is painted black
 * on a device, and nothing here tells, so no later value falls back to it.
 */
function lastRead(values: string[], accepts: Accepts, ruled: (value: string) => unknown): unknown {
  for (let at = values.length - 1; at >= 0; at -= 1) {
    const value = values[at] as string;
    if (at < values.length - 1 && SERVED.test(value)) break;
    const next = value && !REFUSED.test(value) && accepts(value) ? ruled(value) : undefined;
    if (next !== undefined) return next;
    if (final(value, accepts)) break;
  }
  return undefined;
}

/**
 * A `style` this reading would cut or trim where a browser does not: a comment,
 * an escape, an entity, a `;` inside quotes or brackets, any `[` or `{`, or white
 * space CSS does not know.
 */
const unsplittable = (styles: string): boolean =>
  // A comment or an escape can open or close a quote, so they are looked for first.
  /[^\S\t\n\f\r ]|\\|\/\*/.test(styles) ||
  /["'()[\]{}]/.test(styles.replace(/"[^";]*"|'[^';]*'|\((?:[^();'"]|"[^";]*"|'[^';]*')*\)/g, '')) ||
  // An entity is not decoded yet, and brackets of two kinds do not close each other.
  /&|[[\]{}]/.test(styles.replace(/"[^";]*"|'[^';]*'/g, ''));

/** Whether CSS accepts this value of the property on the element, and the device can read it. */
function takes(tag: string, name: string, value: string): boolean {
  return !REFUSED.test(value) && (acceptsOf(tag, name)?.(value) ?? false);
}

/**
 * The one declaration of a property that CSS surely applies and this reader
 * takes. Beside an attribute only it may win, and only it may lose its mark.
 */
function sure(tag: string, all: Declaration[], written: string, around: Around): Declaration | undefined {
  const name = camel(written);
  const one = certain(all, written);
  return one && !SERVED.test(one.value) && takes(tag, name, one.value) && !doubted(all, name, around) ? one : undefined;
}

/** Strips `!important`, which the device reads as part of a value, from a sure declaration. */
export function unmark({ props, styles, tag }: XmlAST, around: Around): void {
  const style = props.style as Record<string, unknown> | undefined;
  if (style === undefined || styles === undefined || unsplittable(styles)) return;
  const all = declarations(styles);
  for (const written of new Set(all.map((one) => one.name))) {
    const name = camel(written);
    // Asked first: each name past it reads the whole `style`.
    if (!acceptsOf(tag, name)) continue;
    const one = sure(tag, all, written, around);
    if (one?.important && typeof style[name] === 'string') style[name] = one.value;
  }
}

/**
 * The values that may be drawn for a property. Beside an attribute, the sure
 * one. With none, a paint may take each one written in its own case, unless a
 * mark is among them and nothing is sure.
 */
function candidates(tag: string, all: Declaration[], written: string, beside: boolean, around: Around): string[] {
  const one = sure(tag, all, written, around);
  const only = one ? [one.value] : [];
  if (beside) return only;
  if (!PAINTS.has(camel(written))) return [];
  if (all.some((other) => other.important && sets(other.name, written))) return only;
  return all.filter((other) => other.name === written && !other.cased).map((other) => other.value);
}

export function styleWins({ props, styles, tag }: XmlAST, ruled: Ruled, around: Around): void {
  const style = props.style as Record<string, unknown> | undefined;
  if (style === undefined || styles === undefined || unsplittable(styles)) return;
  const attributes = props as Record<string, unknown>;
  const all = declarations(styles);
  for (const written of new Set(all.map((one) => one.name))) {
    const name = camel(written);
    const accepts = acceptsOf(tag, name);
    // With no attribute, every other declaration stays the library's to read, as it parsed it.
    if (!accepts) continue;
    const values = candidates(tag, all, written, name in attributes, around);
    const winner = lastRead(values, accepts, (value) => ruled(name, value, tag));
    if (winner === undefined) continue;
    style[name] = winner;
    delete attributes[name];
  }
  // The library's parser has no `none`, and no transform is what it means; a kept attribute would show through.
  if (style.transform === 'none' && !('transform' in attributes)) delete style.transform;
}
