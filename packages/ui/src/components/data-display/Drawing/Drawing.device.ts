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
/** The white space Java's `trim()` strips. `\s` also takes a non-breaking space, which throws there. */
const SPACE = String.raw`[\t\n\f\r ]`;
/** What `SVGLength` reads. */
const LENGTH = new RegExp(String.raw`^${SPACE}*(?:normal|${NUMBER}(?:%|px|em|ex|pt|pc|mm|cm|in)?)?${SPACE}*$`);
/** What `PropHelper.fromRelative` reads: the same, without `ex`. */
const RELATIVE = new RegExp(String.raw`^${SPACE}*(?:normal|${NUMBER}(?:%|px|em|pt|pc|mm|cm|in)?)?${SPACE}*$`);
const PLAIN_NUMBER = new RegExp(String.raw`^${SPACE}*${NUMBER}${SPACE}*$`);
/** A number and a unit CSS reads in any case, `rem` and `Q` included. */
const UNIT = new RegExp(String.raw`(${NUMBER})(rem|px|em|ex|pt|pc|mm|cm|in|q)(?![A-Za-z])`, 'gi');
const ANGLE = new RegExp(String.raw`^${SPACE}*(${NUMBER})(deg|grad|rad|turn)${SPACE}*$`, 'i');
const DEGREES = new Map([
  ['deg', 1],
  ['grad', 0.9],
  ['rad', 180 / Math.PI],
  ['turn', 360],
]);
/** CSS's size keywords, as the lengths a browser gives them. */
const FONT_SIZES = new Map([
  ['xx-small', '9'],
  ['x-small', '10'],
  ['small', '13'],
  ['medium', '16'],
  ['large', '18'],
  ['x-large', '24'],
  ['xx-large', '32'],
  ['xxx-large', '48'],
  ['smaller', '0.83em'],
  ['larger', '1.2em'],
]);
const TEXT_TAGS = new Set(['text', 'tspan', 'textPath']);
/** A line break or a tab written as a reference, which the device does not decode. */
const SPACE_REFERENCE = /&#(?:x0*[9ad]|0*(?:9|10|13));/gi;
/**
 * What these two may carry: `react-native-svg` hands every other attribute of
 * them to the native view as written, and a view prop of the wrong type throws.
 */
const ONLY: Record<string, Set<string>> = {
  svg: new Set(
    (
      'viewBox preserveAspectRatio width height style transform id opacity color backgroundColor display focusable ' +
      'fill fillOpacity fillRule stroke strokeWidth strokeOpacity strokeDasharray strokeDashoffset strokeLinecap ' +
      'strokeLinejoin strokeMiterlimit font fontSize fontFamily fontWeight fontStyle fontStretch fontVariant ' +
      'fontVariantLigatures fontFeatureSettings fontVariationSettings letterSpacing wordSpacing kerning ' +
      'textAnchor textDecoration x y overflow visibility clip clipPath clipRule mask filter marker markerStart markerMid ' +
      'markerEnd direction dominantBaseline background writingMode paintOrder shapeRendering textRendering ' +
      'colorInterpolation xmlSpace'
    ).split(' '),
  ),
  feOffset: new Set(['x', 'y', 'width', 'height', 'result', 'in', 'dx', 'dy', 'id']),
};

/** The units the device does not know, each as one it does: what one is worth, and in which. */
const AS_KNOWN = new Map<string, [number, string]>([
  ['rem', [16, 'px']],
  ['q', [0.25, 'mm']],
]);

/** `10PX` as `10px`, `1rem` as 16px and `4q` as `1mm`: the device reads none of them as written. */
const units = (value: string): string =>
  value.replace(UNIT, (_, size: string, unit: string) => {
    const name = unit.toLowerCase();
    const [worth, known] = AS_KNOWN.get(name) ?? [];
    return worth === undefined ? `${size}${name}` : `${Number(size) * worth}${known}`;
  });

/** The items of a list, split as `react-native-svg` splits it. */
const listed = (value: string): string[] => value.replaceAll(',', ' ').trim().split(/\s+/);

const keepIf = (pattern: RegExp): Rule => {
  return (value) => {
    if (typeof value !== 'string') return typeof value === 'number' ? value : undefined;
    const written = units(value);
    return pattern.test(written) ? written : undefined;
  };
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
  const written = units(value);
  return listed(written).every((item) => LENGTH.test(item)) ? written : undefined;
};

/** `width` and `height`: a nested `<svg>` reads them without `ex`. */
const size: Rule = (value, tag) => (tag === 'svg' ? relative : length)(value, tag);

const dashes: Rule = (value) => {
  if (typeof value !== 'string' || value === 'none') return value;
  const written = units(value);
  return listed(written).every((item) => LENGTH.test(item) && !item.startsWith('-')) ? written : undefined;
};

const text: Rule = (value) => String(value);
const textOnly: Rule = (value) => (typeof value === 'string' ? value : undefined);

/** One line, the first named: the device draws no two at once. */
const decoration: Rule = (value) =>
  listed(String(value)).find((name) => ['none', 'underline', 'overline', 'line-through', 'blink'].includes(name));

/** An angle as degrees. The device has no `auto-start-reverse`, so it takes `auto`. */
const orientation: Rule = (value) => {
  if (value === 'auto' || value === 'auto-start-reverse') return 'auto';
  const [, size, unit = ''] = ANGLE.exec(String(value)) ?? [];
  if (size !== undefined) return String(Number(size) * (DEGREES.get(unit.toLowerCase()) ?? 1));
  return PLAIN_NUMBER.test(String(value)) ? value : undefined;
};
/** `0.5` or `50%` as a number: a `style` on an `<svg>` reaches its view, which takes no text. */
const fraction: Rule = (value) => {
  const written = String(value).trim();
  const amount = written.endsWith('%') ? written.slice(0, -1) : written;
  if (!PLAIN_NUMBER.test(amount)) return undefined;
  return Number(amount) / (amount === written ? 1 : 100);
};
/** A browser shows the content whole for these, in any case; the view takes only `visible` of them. */
const WHOLE = new Set(['visible', 'auto', 'inherit', 'initial', 'unset']);
const overflow: Rule = (value, tag) => {
  const name = String(value).toLowerCase();
  return WHOLE.has(name) ? 'visible' : oneOf('hidden', 'scroll')(name, tag);
};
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
  fontSize: (value, tag) => relative(FONT_SIZES.get(String(value).trim()) ?? value, tag),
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
  // The device leans an `oblique` by its own angle.
  fontStyle: (value, tag) =>
    oneOf('normal', 'italic', 'oblique')(String(value).startsWith('oblique ') ? 'oblique' : value, tag),
  fontVariantLigatures: oneOf('normal', 'none'),
  fontFamily: text,
  fontFeatureSettings: text,
  fontVariationSettings: text,
  textAnchor: oneOf('start', 'middle', 'end'),
  textDecoration: decoration,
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
  orient: orientation,
  markerUnits: oneOf('strokeWidth', 'userSpaceOnUse'),
  // Names the device takes as text, which `parse` reads as numbers when they look like one.
  result: text,
  in: text,
  in2: text,
  href: text,
  xlinkHref: text,
  id: textOnly,
  display: only('svg', oneOf('none')),
  overflow,
  direction: oneOf('ltr', 'rtl'),
  opacity: only('svg', fraction),
  mode: only('feBlend', oneOf('normal', 'multiply', 'screen', 'darken', 'lighten')),
  type: only('feColorMatrix', oneOf('matrix', 'saturate', 'hueRotate', 'luminanceToAlpha')),
  operator: only('feComposite', oneOf('over', 'in', 'out', 'atop', 'xor', 'arithmetic')),
  edgeMode: oneOf('duplicate', 'wrap', 'none'),
  filterUnits: oneOf('objectBoundingBox', 'userSpaceOnUse'),
  primitiveUnits: oneOf('objectBoundingBox', 'userSpaceOnUse'),
  // Not SVG attributes, or ones the device crashes on whatever they hold.
  accessible: dropped,
  accessibilityLabel: dropped,
  testID: dropped,
  verticalAlign: dropped,
  pointerEvents: dropped,
  matrix: dropped,
  // React's own props: a `ref` of text throws, and the other two are not attributes.
  ref: dropped,
  key: dropped,
  dangerouslySetInnerHTML: dropped,
};

/** `on…` is a script to a browser's image and a handler to the device. */
const unwanted = (name: string, tag: string): boolean =>
  name.startsWith('on') || (Object.hasOwn(ONLY, tag) && !ONLY[tag]?.has(name));

/** What one attribute becomes, or `undefined` to drop it; a `style` is checked declaration by declaration. */
function ruled(name: string, value: unknown, tag: string): unknown {
  if (unwanted(name, tag)) return undefined;
  if (name === 'style') {
    if (typeof value !== 'object' || value === null) return undefined;
    check(value as Record<string, unknown>, tag);
    return value;
  }
  return Object.hasOwn(RULES, name) ? RULES[name]?.(value as Value, tag) : value;
}

/** Applies the rules to one set of attributes, or to a `style`'s declarations. */
function check(attributes: Record<string, unknown>, tag: string): void {
  for (const [name, value] of Object.entries(attributes)) {
    const next = ruled(name, value, tag);
    if (next === undefined) delete attributes[name];
    else attributes[name] = next;
  }
}

/** CSS's marker, which the device reads as part of the value. */
const IMPORTANT = /\s*!\s*important\s*$/i;

function unmarked(style: unknown): void {
  if (typeof style !== 'object' || style === null) return;
  const declarations = style as Record<string, unknown>;
  for (const [name, value] of Object.entries(declarations)) {
    if (typeof value === 'string') declarations[name] = value.replace(IMPORTANT, '');
  }
}

/** The names a `style` writes as CSS does (`font-size`, never `fontSize`), as the parser keys them. */
function cssNames(style: string): string[] {
  return style
    .split(';')
    .map((declaration) => declaration.split(':')[0]?.trim() ?? '')
    .filter((name) => name === name.toLowerCase())
    .map((name) => name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()));
}

/**
 * A browser draws what an element's `style` declares over its attribute and a
 * device the other way round, so an attribute its `style` still declares goes.
 */
function styleWins({ props, styles }: XmlAST): void {
  const style = props.style as Record<string, unknown> | undefined;
  if (style === undefined || styles === undefined) return;
  for (const name of cssNames(styles)) {
    if (Object.hasOwn(style, name) && style[name] !== '') delete (props as Record<string, unknown>)[name];
  }
}

function walk(node: XmlAST): void {
  unmarked(node.props.style);
  check(node.props, node.tag);
  styleWins(node);
  for (const child of node.children) {
    if (typeof child !== 'string') walk(child);
  }
}

/** The parsed document with nothing left in it that throws on a device. */
export function deviceSafe(root: XmlAST): XmlAST {
  walk(root);
  // The root is clipped to its box, as the web's image is, whatever it says.
  const props = root.props as Record<string, unknown>;
  const style = (props.style ?? {}) as Record<string, unknown>;
  delete props.overflow;
  delete style.overflow;
  // `Svg` gives a `style` to its view and to the group inside: an opacity there would count twice.
  if (style.opacity !== undefined) props.opacity = style.opacity;
  delete style.opacity;
  return root;
}
