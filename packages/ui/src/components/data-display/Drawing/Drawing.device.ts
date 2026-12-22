import type { XmlAST } from 'react-native-svg';

import { readablePath, readablePoints } from './Drawing.path';

/**
 * `react-native-svg` hands some attributes to Android as text and parses them
 * there without a catch, so one bad value takes the app down. Each is checked
 * here against what that parser reads: a value it would throw on is dropped, as
 * a browser ignores it.
 */

type Value = XmlAST['props'][string] | number | boolean;
/** The value to hand on, or `undefined` to drop the attribute. */
type Rule = (value: Value, tag: string) => Value;

const NUMBER = String.raw`[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?`;
/** What `SVGLength` reads. */
const LENGTH = new RegExp(String.raw`^\s*(?:normal|${NUMBER}(?:%|px|em|ex|pt|pc|mm|cm|in)?)?\s*$`);
/** What `PropHelper.fromRelative` reads: the same, without `ex`. */
const RELATIVE = new RegExp(String.raw`^\s*(?:normal|${NUMBER}(?:%|px|em|pt|pc|mm|cm|in)?)?\s*$`);
const PLAIN_NUMBER = new RegExp(String.raw`^\s*${NUMBER}\s*$`);
const TEXT_TAGS = new Set(['text', 'tspan', 'textPath']);
/** A line break or a tab written as a reference, which the device does not decode. */
const SPACE_REFERENCE = /&#(?:x0*[9ad]|0*(?:9|10|13));/gi;

const keepIf = (pattern: RegExp): Rule => {
  return (value) =>
    typeof value === 'number' || (typeof value === 'string' && pattern.test(value)) ? value : undefined;
};

const oneOf = (...names: string[]): Rule => {
  return (value) => (typeof value === 'string' && names.includes(value) ? value : undefined);
};

const only = (tag: string, rule: Rule): Rule => {
  return (value, element) => (element === tag ? rule(value, element) : value);
};

const length = keepIf(LENGTH);
const relative = keepIf(RELATIVE);

/** A length, where a `<text>` takes one per glyph. */
const perGlyph: Rule = (value, tag) => {
  if (!TEXT_TAGS.has(tag) || typeof value !== 'string') return length(value, tag);
  const items = value.replaceAll(',', ' ').trim().split(/\s+/);
  return items.every((item) => LENGTH.test(item)) ? value : undefined;
};

/** `width` and `height`: a nested `<svg>` reads them without `ex`. */
const size: Rule = (value, tag) => (tag === 'svg' ? relative : length)(value, tag);

const dashes: Rule = (value) => {
  if (typeof value !== 'string' || value === 'none') return value;
  const items = value.replaceAll(',', ' ').trim().split(/\s+/);
  return items.every((item) => LENGTH.test(item) && !item.startsWith('-')) ? value : undefined;
};

const text: Rule = (value) => String(value);
const dropped: Rule = () => undefined;

const RULES: Record<string, Rule> = {
  d: (value) => readablePath(String(value).replace(SPACE_REFERENCE, ' ')),
  points: (value) => readablePoints(String(value).replace(SPACE_REFERENCE, ' ')),
  x: perGlyph,
  y: perGlyph,
  dx: perGlyph,
  dy: perGlyph,
  rotate: (value, tag) => (TEXT_TAGS.has(tag) ? perGlyph(value, tag) : value),
  width: size,
  height: size,
  rx: length,
  ry: length,
  cx: length,
  cy: length,
  r: length,
  x1: length,
  y1: length,
  x2: length,
  y2: length,
  fx: length,
  fy: length,
  refX: length,
  refY: length,
  markerWidth: length,
  markerHeight: length,
  strokeWidth: length,
  strokeDasharray: dashes,
  fontSize: relative,
  letterSpacing: relative,
  wordSpacing: relative,
  kerning: relative,
  inlineSize: relative,
  startOffset: relative,
  textLength: (value, tag) => (String(value).trim().startsWith('-') ? undefined : relative(value, tag)),
  baselineShift: (value, tag) =>
    value === 'sub' || value === 'super' || value === 'baseline' ? value : relative(value, tag),
  fontWeight: (value) =>
    typeof value === 'number' ||
    value === 'normal' ||
    value === 'bold' ||
    value === 'bolder' ||
    value === 'lighter' ||
    PLAIN_NUMBER.test(String(value))
      ? value
      : undefined,
  fontStyle: oneOf('normal', 'italic', 'oblique'),
  fontVariantLigatures: oneOf('normal', 'none'),
  fontFamily: text,
  fontFeatureSettings: text,
  fontVariationSettings: text,
  textAnchor: oneOf('start', 'middle', 'end'),
  textDecoration: oneOf('none', 'underline', 'overline', 'line-through', 'blink'),
  alignmentBaseline: oneOf(
    'baseline',
    'text-bottom',
    'alphabetic',
    'ideographic',
    'middle',
    'central',
    'mathematical',
    'text-top',
    'bottom',
    'center',
    'top',
    'text-before-edge',
    'text-after-edge',
    'before-edge',
    'after-edge',
    'hanging',
  ),
  method: only('textPath', oneOf('align', 'stretch')),
  spacing: only('textPath', oneOf('auto', 'exact')),
  side: only('textPath', oneOf('left', 'right')),
  midLine: only('textPath', oneOf('sharp', 'smooth')),
  lengthAdjust: oneOf('spacing', 'spacingAndGlyphs'),
  orient: (value) => {
    if (value === 'auto' || value === 'auto-start-reverse') return 'auto';
    return PLAIN_NUMBER.test(String(value)) ? value : undefined;
  },
  mode: only('feBlend', oneOf('normal', 'multiply', 'screen', 'darken', 'lighten')),
  type: only('feColorMatrix', oneOf('matrix', 'saturate', 'hueRotate', 'luminanceToAlpha')),
  operator: only('feComposite', oneOf('over', 'in', 'out', 'atop', 'xor', 'arithmetic')),
  edgeMode: oneOf('duplicate', 'wrap', 'none'),
  filterUnits: oneOf('objectBoundingBox', 'userSpaceOnUse'),
  primitiveUnits: oneOf('objectBoundingBox', 'userSpaceOnUse'),
  // Not SVG attributes, or ones the device crashes on whatever they hold.
  verticalAlign: dropped,
  pointerEvents: dropped,
  matrix: dropped,
};

/** Applies the rules to one set of attributes, or to a `style`'s declarations. */
function check(attributes: Record<string, unknown>, tag: string): void {
  for (const [name, value] of Object.entries(attributes)) {
    if (name === 'style' && typeof value === 'object' && value !== null) {
      check(value as Record<string, unknown>, tag);
      continue;
    }
    if (!Object.hasOwn(RULES, name)) continue;
    const next = RULES[name]?.(value as Value, tag);
    if (next === undefined) delete attributes[name];
    else attributes[name] = next;
  }
}

/** The parsed document with nothing left in it that throws on a device. */
export function deviceSafe(node: XmlAST): XmlAST {
  check(node.props, node.tag);
  for (const child of node.children) {
    if (typeof child !== 'string') deviceSafe(child);
  }
  return node;
}
