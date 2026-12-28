import * as React from 'react';
import { parse } from 'react-native-svg';
import type { XmlAST } from 'react-native-svg';
import type * as Gradient from 'react-native-svg/lib/typescript/lib/extract/extractGradient';
import type * as Props from 'react-native-svg/lib/typescript/lib/extract/extractProps';
import type * as Text from 'react-native-svg/lib/typescript/lib/extract/extractText';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { deviceSafe } from './Drawing.device';

/**
 * What a device draws from an element with both an attribute and a `style`.
 * `react-native-web` hands the `style` to a browser, which hides it, so this
 * asks the library's own extraction. Its colour reader is `processColor`, here
 * over `@react-native/normalize-colors`, React Native's own.
 */
const module = 'react-native-svg/lib/module/lib/extract';
let props: typeof Props;
let text: typeof Text;
let gradient: typeof Gradient;
beforeAll(async () => {
  props = await vi.importActual(`${module}/extractProps`);
  text = await vi.importActual(`${module}/extractText`);
  gradient = await vi.importActual(`${module}/extractGradient`);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterAll(() => {
  vi.restoreAllMocks();
});

type Given = Record<string, unknown>;

/** After the element under test: what a `url()` here may name, each with its own kind. */
const DEFS = [
  'linearGradient a',
  'clipPath c',
  'clipPath c2',
  'mask m',
  'mask m2',
  'filter f',
  'filter f2',
  'marker k',
  'marker k2',
]
  .map((entry) => entry.split(' '))
  .map(([tag, id]) => `<${tag} id="${id}"/>`)
  .join('');

/** What `react-native-svg` is handed for an element. */
function handed(tag: string, attributes: string): Given {
  const seen: Given[] = [];
  parse(`<svg><${tag} ${attributes}/>${DEFS}</svg>`, (root: XmlAST) => {
    const child = deviceSafe(root).children[0];
    if (typeof child === 'object') seen.push({ ...child.props });
    return root;
  });
  return seen[0] ?? {};
}

/** What the library makes of those props, as each element asks it to. */
function drawn(tag: string, given: Given): unknown {
  if (tag === 'stop') {
    const stop = React.createElement('stop', given);
    return gradient.default({ id: 'g', children: [stop] }, null)?.gradient;
  }
  const merged = props.propsAndStyles(given) as Given;
  const all = {
    extracted: props.extract({}, given),
    font: text.extractFont(merged),
  };
  if (tag !== 'tspan') return all;
  const { alignmentBaseline, baselineShift, inlineSize } = text.default(merged, false);
  return { ...all, alignmentBaseline, baselineShift, inlineSize };
}

interface Row {
  tag?: string;
  property: string;
  attribute: string;
  wins: string[];
  unread: string[];
  /** Attributes the property needs beside it to be read at all. */
  with?: string;
}

const PAINTS = ['red', 'none', 'currentColor', 'rgb(100%, 0%, 0%)', 'hsl(0, 100%, 50%)'];
/** Each one a browser refuses, so the attribute stands. */
const BAD_COLOURS = [
  'rgb(10,20)',
  'rgb(10 20)',
  'rgb(10, 20 30)',
  'rgb(10 20,30)',
  'rgba(10,20,30/0.5)',
  'burntsienna',
  'rgb(10,20,30) red',
  'url(#a) blue',
  'url(#g) red',
  'red:blue',
];
const NO_PAINT = [
  'junk',
  '#12',
  'color(display-p3 1 0 0)',
  'oklch(0.5 0.1 100)',
  'var(--x, #f00)',
  'inherit',
  'url("#a")',
  'none ',
  'red icc-color(x)',
  ...BAD_COLOURS,
].filter((value) => value === value.trim());

const ROWS: Row[] = [
  { property: 'fill', attribute: '#2f6f4e', wins: PAINTS, unread: [...NO_PAINT, 'url(#a)'] },
  { property: 'stroke', attribute: '#2f6f4e', wins: PAINTS, unread: [...NO_PAINT, 'url(#a)'] },
  {
    property: 'color',
    attribute: '#2f6f4e',
    wins: ['red'],
    unread: ['junk', 'currentColor', 'inherit', ...BAD_COLOURS.slice(0, 7)],
  },
  {
    property: 'opacity',
    attribute: '0.5',
    wins: ['0.25', '20%'],
    unread: ['junk', 'inherit', '3.'],
  },
  {
    property: 'fill-opacity',
    attribute: '0.5',
    wins: ['0.25', '20%'],
    unread: ['junk', '3.'],
  },
  {
    property: 'stroke-opacity',
    attribute: '0.5',
    wins: ['0.25'],
    unread: ['junk', '3.'],
  },
  {
    tag: 'path',
    property: 'fill-rule',
    attribute: 'evenodd',
    wins: ['nonzero'],
    unread: ['junk', 'inherit'],
  },
  {
    tag: 'path',
    property: 'clip-rule',
    attribute: 'evenodd',
    wins: ['nonzero'],
    unread: ['junk'],
  },
  {
    property: 'stroke-width',
    attribute: '2',
    wins: ['6'],
    unread: ['thick', 'inherit', '8.', '-3', '-3px', '-5%', 'normal'],
  },
  {
    property: 'stroke-dasharray',
    attribute: '4 2',
    wins: ['1 1', 'none'],
    unread: ['x', '-1 2', '4,,2', '4,2,', ',4', '6.', 'normal'],
  },
  {
    property: 'stroke-dashoffset',
    attribute: '2',
    wins: ['5'],
    unread: ['2px', 'junk', '8.'],
    with: 'stroke-dasharray="4 2"',
  },
  {
    property: 'stroke-linecap',
    attribute: 'round',
    wins: ['square'],
    unread: ['junk'],
  },
  {
    property: 'stroke-linejoin',
    attribute: 'round',
    wins: ['bevel'],
    unread: ['arcs'],
  },
  {
    property: 'stroke-miterlimit',
    attribute: '2',
    wins: ['8'],
    unread: ['junk', '0', '8.'],
  },
  {
    property: 'vector-effect',
    attribute: 'non-scaling-stroke',
    wins: ['none'],
    unread: ['junk'],
  },
  {
    property: 'clip-path',
    attribute: 'url(#c)',
    wins: ['none'],
    unread: ['url(#c2)', 'inset(50%)', 'url("#c2")'],
  },
  {
    property: 'mask',
    attribute: 'url(#m)',
    wins: ['none'],
    unread: ['url(#m2)', 'junk'],
  },
  {
    property: 'filter',
    attribute: 'url(#f)',
    wins: ['none'],
    unread: ['url(#f2)', 'blur(2px)'],
  },
  {
    tag: 'path',
    property: 'marker-start',
    attribute: 'url(#k)',
    wins: ['none'],
    unread: ['url(#k2)', 'junk'],
  },
  {
    tag: 'path',
    property: 'marker-mid',
    attribute: 'url(#k)',
    wins: ['none'],
    unread: ['url(#k2)', 'junk'],
  },
  {
    tag: 'path',
    property: 'marker-end',
    attribute: 'url(#k)',
    wins: ['none'],
    unread: ['url(#k2)', 'junk'],
  },
  {
    property: 'display',
    attribute: 'none',
    wins: ['inline'],
    unread: ['junk'],
  },
  {
    property: 'transform',
    attribute: 'translate(30 0)',
    wins: ['scale(2, 3)', 'matrix(1,0,0,1,0,20)', 'scale(2) rotate(0)scale(+2)', 'translate(0)', 'none'],
    unread: [
      'translate(0 20)',
      'translate(0,20)',
      'translate(20)',
      'translate(0 0)',
      'translate(1e1,0)',
      'rotate(20)',
      'rotate(20,50,50)',
      'rotate(20 50 50)',
      'rotate(1 2)',
      'rotate(45deg)',
      'translate(10px, 5px)',
      'scale(.5 1)',
      'skewX(10)',
      'skewY(10)',
      'matrix(1 0 0 1 0 20)',
      'matrix(1,0 0,1,0,20)',
      'scale(.5) translate(10,0)',
      'scale(.5), scale(.5)',
      'scale(.5),',
      'scale (.5)',
      'matrix(1,0,0,1)',
      'scale(1,2,3)',
      'scale(1.e1)',
      'scale(2)\u00a0scale(2)',
      'junk',
    ],
  },
  {
    tag: 'g',
    property: 'font-size',
    attribute: '12',
    wins: ['20'],
    unread: ['huge', '-1', '-2px', '-10%', '6.', 'normal'],
  },
  {
    tag: 'g',
    property: 'font-weight',
    attribute: 'bold',
    wins: ['100'],
    unread: ['heavy', '2000', '1001', '0', '0.5', '-2', '6.'],
  },
  {
    tag: 'g',
    property: 'font-style',
    attribute: 'italic',
    wins: ['normal'],
    unread: ['slanted'],
  },
  {
    tag: 'g',
    property: 'font-family',
    attribute: 'serif',
    wins: ['monospace', '"Open Sans"'],
    unread: ['"Open Sans", sans-serif', 'var(--f)', 'inherit', '123abc', 'Open "Sans"', 'serif, inherit'],
  },
  {
    tag: 'g',
    property: 'font-feature-settings',
    attribute: 'liga',
    wins: ['"kern" 1', 'normal'],
    unread: ['inherit', 'kern', 'junk'],
  },
  {
    tag: 'g',
    property: 'font-variation-settings',
    attribute: 'wght',
    wins: ['"wdth" 90'],
    unread: ['unset', 'wdth', '"wdth"'],
  },
  {
    tag: 'g',
    property: 'font-variant-ligatures',
    attribute: 'none',
    wins: ['normal'],
    unread: ['some'],
  },
  {
    tag: 'g',
    property: 'text-anchor',
    attribute: 'middle',
    wins: ['end'],
    unread: ['centre'],
  },
  {
    tag: 'g',
    property: 'text-decoration',
    attribute: 'underline',
    wins: ['line-through'],
    unread: ['wavy', 'underline junk'],
  },
  {
    tag: 'g',
    property: 'letter-spacing',
    attribute: '1',
    wins: ['2'],
    unread: ['1ex', '6.'],
  },
  {
    tag: 'g',
    property: 'word-spacing',
    attribute: '1',
    wins: ['2'],
    unread: ['wide', '6.'],
  },
  {
    tag: 'g',
    property: 'kerning',
    attribute: '1',
    wins: [],
    unread: ['2', 'auto'],
  },
  {
    tag: 'tspan',
    property: 'alignment-baseline',
    attribute: 'hanging',
    wins: ['middle'],
    unread: ['auto', 'center', 'top', 'bottom', 'text-top', 'text-bottom'],
  },
  {
    tag: 'tspan',
    property: 'baseline-shift',
    attribute: 'sub',
    wins: ['4px'],
    unread: ['super', 'up', 'normal', '6.'],
  },
  {
    tag: 'tspan',
    property: 'inline-size',
    attribute: '10',
    wins: [],
    unread: ['20', '20px', '1ex'],
  },
  {
    tag: 'stop',
    property: 'stop-color',
    attribute: '#2f6f4e',
    wins: ['red'],
    unread: ['junk', 'color(display-p3 1 0 0)', 'currentColor', 'inherit', 'none', ...BAD_COLOURS],
  },
  {
    tag: 'stop',
    property: 'stop-opacity',
    attribute: '0.5',
    wins: ['0.25'],
    unread: ['junk', '3.'],
  },
];

const camel = (name: string): string => name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
const cases = (kind: 'wins' | 'unread') =>
  ROWS.flatMap((row) => row[kind].map((value) => [row.property, value, row] as const));
const written = ({ property, with: beside = '' }: Row, value: string, style?: string): string =>
  `${beside} ${property}='${value}'${style === undefined ? '' : ` style='${property}:${style}'`}`;

describe('an attribute beside a style', () => {
  it.each(cases('wins'))('gives way: %s: %s', (_property, value, row) => {
    const tag = row.tag ?? 'rect';
    const both = handed(tag, written(row, row.attribute, value));
    expect(both).not.toHaveProperty(camel(row.property));
    // As the style alone would draw it, and not as the attribute it replaces.
    expect(drawn(tag, both)).toStrictEqual(
      drawn(tag, handed(tag, `${row.with ?? ''} style='${row.property}:${value}'`)),
    );
    expect(drawn(tag, both)).not.toStrictEqual(drawn(tag, handed(tag, written(row, row.attribute))));
  });

  it.each(cases('unread'))('stays: %s: %s', (_property, value, row) => {
    const tag = row.tag ?? 'rect';
    const both = handed(tag, written(row, row.attribute, value));
    expect(both).toHaveProperty(camel(row.property));
    expect(drawn(tag, both)).toStrictEqual(drawn(tag, handed(tag, written(row, row.attribute))));
  });

  // The form Figma writes for a Display P3 document.
  it.each([
    ['rect', 'fill'],
    ['rect', 'stroke'],
    ['stop', 'stop-color'],
  ])('keeps the hex of a P3 export on a %s %s, with its attribute or without', (tag, property) => {
    const style = `style='${property}:#2f6f4e;${property}:color(display-p3 0.18 0.43 0.3);'`;
    const hex = drawn(tag, handed(tag, `${property}='#2f6f4e'`));
    expect(drawn(tag, handed(tag, `${property}='#2f6f4e' ${style}`))).toStrictEqual(hex);
    expect(drawn(tag, handed(tag, style))).toStrictEqual(hex);
  });

  it.each([
    ['rect', 'width', '100', '50px'],
    ['rect', 'height', '100', '50'],
    ['rect', 'rx', '4', '8'],
    ['circle', 'r', '10', '20px'],
    ['circle', 'cx', '10', '20'],
    ['line', 'x1', '10', '120'],
    ['text', 'x', '10', '100'],
    ['text', 'dy', '10', '100'],
    ['path', 'd', 'M0 0H10', 'M20 20H60'],
    ['polygon', 'points', '0 0 10 0 0 10', '0,0 5,5 0,5'],
    ['feFlood', 'flood-color', 'red', 'blue'],
    ['feFlood', 'flood-opacity', '0.5', '1'],
    ['feDiffuseLighting', 'lighting-color', 'red', 'blue'],
    ['linearGradient', 'transform', 'rotate(45)', 'rotate(90)'],
    ['rect', 'visibility', 'hidden', 'visible'],
    ['rect', 'font-size', '12', '20'],
    ['textPath', 'font-size', '12', '20'],
    ['g', 'stop-color', 'red', 'blue'],
    ['g', 'dominant-baseline', 'middle', 'hanging'],
    ['g', 'paint-order', 'stroke', 'fill'],
    ['g', 'font-stretch', 'condensed', 'expanded'],
    ['g', 'font-variant', 'small-caps', 'normal'],
    ['g', 'some-new-thing', '1', '2'],
  ])('stays where the library does not read the style: %s %s', (tag, property, attribute, style) => {
    const both = handed(tag, `${property}="${attribute}" style="${property}:${style}"`);
    expect({ ...both, style: {} }).toStrictEqual({
      ...handed(tag, `${property}="${attribute}"`),
      style: {},
    });
  });

  it('leaves the style alone where there is no attribute to protect', () => {
    expect(handed('rect', 'style="width:10px;visibility:hidden"').style).toStrictEqual({
      width: '10px',
      visibility: 'hidden',
    });
    expect(handed('mask', 'style="mask-type:alpha"').style).toStrictEqual({
      maskType: 'alpha',
    });
  });

  // The library takes the attribute of this one first.
  it('gives way on a mask type it can read', () => {
    expect(handed('mask', 'mask-type="luminance" style="mask-type:alpha"')).toStrictEqual({
      style: { maskType: 'alpha' },
    });
    expect(handed('mask', 'mask-type="alpha" style="mask-type:junk"')).toStrictEqual({
      maskType: 'alpha',
      style: { maskType: 'junk' },
    });
  });
});

describe('a style with no attribute beside it', () => {
  // Left to the library, as on `main`: deleting it would draw the default, black.
  it.each([
    ['rect', 'fill', 'rgb(0 0 0 / 0%)'],
    ['rect', 'fill', 'TRANSPARENT'],
    ['rect', 'fill', 'var(--x, red)'],
    ['rect', 'stroke', 'junk'],
    ['stop', 'stop-color', 'hsla(0,0%,0%,0%)x'],
  ])('keeps the declaration of a %s %s it cannot read: %s', (tag, property, value) => {
    expect(handed(tag, `style="${property}:${value}"`).style).toStrictEqual({
      [camel(property)]: value,
    });
  });

  // CSS applies these over whatever came before, so no earlier colour may stand in for one.
  it.each([
    ['rect', 'fill', 'inherit'],
    ['rect', 'fill', 'initial'],
    ['rect', 'fill', 'unset'],
    ['rect', 'fill', 'revert'],
    ['rect', 'fill', 'revert-layer'],
    ['rect', 'fill', 'NONE'],
    ['rect', 'stroke', 'INHERIT'],
    ['rect', 'stroke', 'CURRENTCOLOR'],
    ['stop', 'stop-color', 'currentColor'],
    ['stop', 'stop-color', 'inherit'],
  ])('gives a %s %s no earlier colour after: %s', (tag, property, value) => {
    const style = `style="${property}:red;${property}:${value};${property}:junk"`;
    expect(handed(tag, style).style).toStrictEqual({ [camel(property)]: 'junk' });
    const two = `style="${property}:red;${property}:${value}"`;
    expect(handed(tag, two).style).toStrictEqual({ [camel(property)]: value });
  });

  // CSS drops `none` as a stop colour, so the earlier one stands.
  it('gives a stop the colour before a `none`', () => {
    expect(handed('stop', 'style="stop-color:red;stop-color:none"').style).toStrictEqual({ stopColor: 'red' });
  });

  // Without the mark the device would draw what a browser ignores. `undefined`: its rules drop it, as on `main`.
  it.each([
    ['width', '10px !important', undefined],
    ['transform', 'translate(30) !important', 'translate(30) !important'],
    ['transform', 'rotate(30) !important', 'rotate(30) !important'],
    ['transform', 'scale(2) !important:x', 'scale(2) !important'],
    ['text-anchor', 'middle !important:x', undefined],
    ['fill', 'junk !important', 'junk !important'],
    ['stroke-width', '12345678901234567px !important', undefined],
  ])('leaves `!important` on a value it does not take: %s: %s', (property, value, given) => {
    const style = handed('text', `style="${property}:${value}"`).style as Given;
    expect(style[camel(property)]).toBe(given);
  });

  // The parser kept the last declaration; an earlier one must not come back.
  it('leaves the last declaration where an earlier one was marked', () => {
    const { style } = handed('rect', 'style="stroke-width:5px !important;stroke-width:7px"');
    expect(style).toHaveProperty('strokeWidth', '7px');
  });

  it('leaves it where the important one is written in another case', () => {
    const { style } = handed('rect', 'style="stroke-width:7px;Stroke-Width:9px !important"');
    expect(style).toHaveProperty('strokeWidth', '7px');
  });

  it.each([
    ['fill', 'red'],
    ['transform', 'scale(2)'],
    ['text-anchor', 'middle'],
  ])('strips `!important` from a value it takes: %s: %s', (property, value) => {
    const { style } = handed('text', `style="${property}: ${value} ! important ;"`);
    expect(style).toHaveProperty(camel(property), value);
  });
});

describe('a style with an attribute beside it', () => {
  // Which declaration CSS chooses is in doubt, or it is one not taken: as on `main`.
  it.each([
    ['fill="lime"', 'fill:red;fill:LIME'],
    ['fill="lime"', 'fill:red;fill:color(srgb 0 1 0)'],
    ['fill="lime"', 'fill:red;fill:var(--x,lime)'],
    ['fill="lime"', 'fill:red;fill:rgb(0 255 0 / 100%)'],
    ['fill="blue"', 'fill:red;FILL:blue'],
    ['fill="blue"', 'fill:red;Fill:blue'],
    ['font-size="20"', 'font-size:12px;font-size:calc(20px)'],
    ['font-size="20"', 'font-size:12px;font:20px Arial'],
    ['font-size="20"', 'font:20px Arial;font-size:12px'],
    ['font-weight="bold"', 'font-weight:400;font:bold 20px Arial'],
    ['stroke-width="2"', 'stroke-width:5;stroke-width:calc(2px)'],
    ['transform="translate(30 0)"', 'transform:scale(2);transform:translate(30px,0)'],
    ['transform="translate(30 0)"', 'transform:none;transform:translate(30px,0)'],
    ['marker-start="url(#k)"', 'marker-start:none;marker:url(#k2)'],
    ['marker-start="none"', 'marker-start:url(#k);marker:none'],
    ['fill="red"', 'fill:red !important;fill:blue'],
    ['fill="green"', 'fill:red !important;fill:blue'],
    ['stroke-width="2"', 'stroke-width:5 !important;stroke-width:2'],
    ['fill="lime"', 'fill:red;fill:inherit'],
    ['fill="lime"', 'fill:red;all:unset'],
    ['fill="lime"', 'all:unset;fill:red'],
    ['font-size="20"', 'font-size:12px;font-size:20vw'],
    ['fill="lime"', 'fill:red;fill:url(x:y#z)'],
    ['fill="lime"', 'fill:red;fill:junk'],
    ['fill="lime"', 'fill:red;fill:'],
    ['stroke-width="2"', 'stroke-width:5;stroke-width:-1'],
    ['fill="lime"', 'fill:red;-webkit-mask:none;FONT:x;fill:junk'],
    ['font-variant-ligatures="none"', 'font-variant-ligatures:normal;font-variant:none'],
    ['alignment-baseline="middle"', 'alignment-baseline:hanging;vertical-align:middle'],
    ['text-decoration="underline"', 'text-decoration:none;text-decoration-line:underline'],
    ['clip-path="url(#q)"', 'clip-path:none;-webkit-clip-path:url(#q)'],
    ['fill="lime"', '\u00a0fill:red'],
    ['fill="lime"', 'fill:red;constructor:x;__proto__:y;fill:junk'],
  ])('keeps %s beside %s', (attribute, style) => {
    const given = handed('tspan', `${attribute} style="${style}"`);
    expect({ ...given, style: {} }).toStrictEqual({ ...handed('tspan', attribute), style: {} });
  });

  it.each([
    'fill:red;fill:blue',
    'fill:junk;fill:blue',
    'FONT-SIZE:2px;fill:blue',
    'fill:blue !important',
    '--fill:red;--Fill:red;fill:blue',
    'fill-opacity:.5;fill:blue;fill-rule:evenodd',
    'font:20px Arial;fill:blue;marker:none',
  ])('gives way to the last declaration: %s', (style) => {
    expect(handed('rect', `fill="red" style="${style}"`)).not.toHaveProperty('fill');
    expect(handed('rect', `fill="red" style="${style}"`).style).toHaveProperty('fill', 'blue');
  });

  // Chromium refuses a keyword of CSS as a name, whatever its case.
  it.each([
    'Default',
    'DEFAULT',
    'Arial, Default',
    'Default, Arial',
    'Arial, INHERIT',
    'Revert-Layer',
    'INHERIT',
    'Initial',
    'UNSET',
    'Revert',
  ])('keeps the font of a text beside font-family:%s', (value) => {
    for (const tag of ['text', 'g', 'tspan']) {
      expect(handed(tag, `font-family="Courier" style="font-family:${value}"`)).toHaveProperty('fontFamily', 'Courier');
    }
  });

  it.each(['Default Sans', 'inherit Sans', "'Default'", 'Serif', 'System-UI'])('takes the font %s', (value) => {
    const style = value.includes("'") ? `"font-family:${value}"` : `'font-family:${value}'`;
    expect(handed('text', `font-family="Courier" style=${style}`)).not.toHaveProperty('fontFamily');
  });

  it('takes the last declaration of two it can read', () => {
    expect(handed('rect', 'fill="red" style="fill:green;fill:blue"').style).toStrictEqual({ fill: 'blue' });
    expect(handed('rect', 'style="fill:green;fill:junk"').style).toStrictEqual({ fill: 'green' });
  });

  it.each([
    ['display', 'none', 'var(--q,block)'],
    ['display', 'none', 'BLOCK'],
    ['fill-rule', 'evenodd', 'NONZERO'],
    ['font-family', 'Courier', 'var(--q,serif)'],
    ['clip-path', 'url(#m2)', 'URL(#M3)'],
  ])('with no attribute leaves %s: %s;%s as the library parsed it', (property, first, last) => {
    const { style } = handed('path', `style="${property}:${first};${property}:${last}"`);
    expect(style).toHaveProperty(camel(property), last);
  });

  it.each(['fill', 'stroke'])('with no attribute keeps the %s the device can paint', (property) => {
    const { style } = handed('rect', `style="${property}:red;${property}:var(--q,blue)"`);
    expect(style).toHaveProperty(property, 'red');
  });

  it.each(['fill', 'stroke'])('with no attribute gives the %s no colour written for another property', (property) => {
    const { style } = handed('rect', `style="${property}:var(--q);color:blue"`);
    expect(style).toHaveProperty(property, 'var(--q)');
  });

  it.each([
    ['rect', 'stroke-miterlimit', '1'],
    ['text', 'font-weight', '1'],
    ['text', 'font-weight', '1000'],
  ])('takes on a %s the %s at its limit, %s', (tag, property, value) => {
    expect(handed(tag, `${property}="500" style="${property}:${value}"`)).not.toHaveProperty(camel(property));
  });

  const D = '1'.repeat(100);
  it('keeps the attribute beside a long run of digits, at once', { timeout: 2000 }, () => {
    expect(handed('rect', `fill="red" style="fill:rgb(${D} ${D} ${D} / ${D}%)"`)).toHaveProperty('fill', 'red');
  });

  it('reads sixteen digits and no more', () => {
    expect(handed('rect', 'opacity="1" style="opacity:0.12345678901234567"')).toHaveProperty('opacity', 1);
    expect(handed('rect', 'opacity="1" style="opacity:0.1234567890123456"')).not.toHaveProperty('opacity');
  });

  it.each([
    ['fill="lime"', 'fill:rgb(12 7 3)'],
    ['fill="lime"', 'fill:rgba(1,2,3,.5)'],
    ['fill="lime"', 'fill:#ABCDEF'],
    ['fill="lime"', 'fill:hwb(120 60% 60%)'],
    ['clip-path="url(#q)"', 'clip-path:none'],
  ])('gives way: %s beside %s', (attribute, style) => {
    const given = handed('rect', `${attribute} style="${style}"`);
    expect(given).not.toHaveProperty(camel(attribute.split('=')[0] as string));
    expect(given.style).toHaveProperty(camel(style.split(':')[0] as string));
  });

  it.each([
    ['transform="scale(2)"', 'transform:matrix(1,0,0,1,5)'],
    ['fill="lime"', 'fill:red;}stroke:blue'],
    ['fill="lime"', 'fill:red !imp'],
  ])('stays: %s beside %s', (attribute, style) => {
    const given = handed('rect', `${attribute} style="${style}"`);
    expect({ ...given, style: {} }).toStrictEqual({ ...handed('rect', attribute), style: {} });
  });

  it('leaves no transform at all for a style of none', () => {
    expect(handed('rect', 'transform="scale(2)" style="transform:none"')).toStrictEqual({ style: {} });
  });

  it.each([
    ['use', 'fill'],
    ['clipPath', 'clip-rule'],
  ])('gives way on a %s', (tag, property) => {
    const [from, to] = property === 'fill' ? ['red', 'blue'] : ['evenodd', 'nonzero'];
    expect(handed(tag, `${property}="${from}" style="${property}:${to}"`)).not.toHaveProperty(camel(property));
  });

  // Chromium applies none of these there, or `contents` hides the element.
  it.each([
    ['rect', 'display="none"', 'display:contents'],
    ['text', 'display="none"', 'display:contents'],
    ['tspan', 'transform="scale(1)"', 'transform:scale(.4)'],
    ['textPath', 'transform="scale(1)"', 'transform:scale(.4)'],
    ['mask', 'transform="scale(1)"', 'transform:scale(.4)'],
    ['mask', 'opacity="1"', 'opacity:.5'],
    ['mask', 'clip-path="none"', 'clip-path:url(#c)'],
    ['rect', 'marker-start="none"', 'marker-start:url(#k)'],
    ['circle', 'marker="none"', 'marker:url(#k)'],
    ['ellipse', 'marker-end="none"', 'marker-end:url(#k)'],
    ['line', 'marker-mid="none"', 'marker-mid:url(#k)'],
    ['line', 'fill="red"', 'fill:blue'],
    ['circle', 'stroke-linejoin="miter"', 'stroke-linejoin:round'],
    ['rect', 'fill-rule="evenodd"', 'fill-rule:nonzero'],
    ['rect', 'clip-rule="evenodd"', 'clip-rule:nonzero'],
    ['g', 'vector-effect="none"', 'vector-effect:non-scaling-stroke'],
    ['image', 'stroke="red"', 'stroke:blue'],
    ['image', 'color="red"', 'color:blue'],
    ['clipPath', 'fill="red"', 'fill:blue'],
  ])('stays on a %s: %s beside %s', (tag, attribute, style) => {
    const given = handed(tag, `${attribute} style="${style}"`);
    expect({ ...given, style: {} }).toStrictEqual({ ...handed(tag, attribute), style: {} });
  });

  it.each(['g', 'use', 'tspan'])('takes display:contents on a %s', (tag) => {
    expect(handed(tag, 'display="none" style="display:contents"')).not.toHaveProperty('display');
  });

  // A browser reads none of these as a declaration of `fill`, or not as this one.
  it.each([
    "font-family:'a;fill:blue;b:c'",
    '/* a:b;fill:blue;c:d */',
    'x:(;fill:blue',
    "x:'a;fill:blue",
    'fill:blue\\',
    'x:"a\\";fill:red;y:"\\"',
    'fill:rgb(/*);fill:red;x:(*/1,2,3)',
  ])('stays beside a style a browser cuts elsewhere: %s', (style) => {
    const quote = style.includes('"') ? "'" : '"';
    expect(handed('rect', `fill="red" style=${quote}${style}${quote}`)).toHaveProperty('fill', 'red');
  });

  it.each([
    'fill:blue;font-family:"Open Sans"',
    'fill:blue;marker-end:url("#a")',
    "fill:blue;-inkscape-font-specification:'a(b)'",
  ])('gives way beside whole quotes and brackets: %s', (style) => {
    const quote = style.includes('"') ? "'" : '"';
    expect(handed('rect', `fill="red" style=${quote}${style}${quote}`)).not.toHaveProperty('fill');
  });

  it.each([
    ['colour', `fill:rgb(${'1'.repeat(100)}%`],
    ['colour closed', `fill:rgb(${'1'.repeat(100)})`],
    ['length', `stroke-width:${'1'.repeat(10_000)}x`],
    ['length repeated', `stroke-width:${'1'.repeat(5000)}x;`.repeat(40)],
  ])('refuses a long run of digits before any reader sees it: %s', { timeout: 2000 }, (_case, style) => {
    const attributes = 'fill="red" stroke-width="2"';
    const given = handed('rect', `${attributes} style="${style}"`);
    expect({ ...given, style: {} }).toStrictEqual({ ...handed('rect', attributes), style: {} });
  });

  it.each([
    ['digits in an attribute', `stroke-width="${'1'.repeat(100_000)}x"`],
    ['digits in a font size', `font-size="${'1'.repeat(100_000)}x"`],
    ['spaces in a length', `stroke-width="1${' '.repeat(100_000)}x"`],
    ['nothing but spaces before a letter', `stroke-width="${' '.repeat(150_000)}x"`],
  ])('reads a long length attribute in linear time: %s', { timeout: 4000 }, (_case, attribute) => {
    expect(handed('rect', `fill="red" ${attribute}`)).toHaveProperty('fill', 'red');
  });

  // Each is asked first whether it is read at all: weighing one reads the whole `style`.
  it('passes over thousands of custom properties at once', { timeout: 2000 }, () => {
    const custom = Array.from({ length: 12_000 }, (_, at) => `--c${at}:red`).join(';');
    expect(handed('rect', `fill="red" style="${custom};fill:blue"`)).not.toHaveProperty('fill');
  });

  it.each([
    ['a colour', `rgb(0${' '.repeat(100_000)}x`],
    ['a variable', `var(--x${' '.repeat(100_000)}x`],
    ['a reference', `url(#z)${' '.repeat(100_000)}x`],
  ])('reads long spaces in %s once', { timeout: 2000 }, (_case, value) => {
    expect(paintOf('rect', 'fill', 'red', value)).not.toBe('blue');
  });

  it('reads path data with a long run of spaces in linear time', { timeout: 4000 }, () => {
    const d = `M0 0${' '.repeat(200_000)}L1 1`;
    expect(handed('path', `d="${d}"`)).toHaveProperty('d', d);
  });
});

/**
 * Where Chromium draws an element differently for a property in its `style` and
 * the library reads it there, measured for every tag and property together.
 * Written out, so a tag or a property lost from the reader's lists is seen.
 */
const SHAPES = 'circle ellipse path polygon polyline rect';
const RUNS = 'text textPath tspan';
const FONTS = 'g svg text tspan';
const STROKED = `${SHAPES} ${RUNS} g line mask svg use`;
const FILLED = `${SHAPES} ${RUNS} g mask svg use`;
const SHOWN = `${SHAPES} ${RUNS} foreignObject g image line svg use`;
const MARKED = 'g mask path polygon polyline svg use';
const TAKEN: [property: string, attribute: string, style: string, tags: string][] = [
  ['alignment-baseline', 'middle', 'hanging', 'text tspan'],
  ['baseline-shift', 'sub', 'super', ''],
  ['baseline-shift', 'sub', '2px', 'text tspan'],
  ['clip-path', 'url(#c)', 'url(#c2)', ''],
  ['clip-path', 'url(#c)', 'none', `${SHOWN} clipPath`],
  ['clip-rule', 'nonzero', 'evenodd', 'clipPath path polygon polyline use'],
  ['color', 'red', 'blue', `${SHAPES} ${RUNS} foreignObject g line mask svg use`],
  // A nested `<svg>` takes no `display` but `none`, in a `style` as in an attribute, so it stays hidden.
  ['display', 'none', 'inline', `${SHOWN.replace(' svg', '')} clipPath mask`],
  ['fill', 'red', 'blue', FILLED],
  ['fill-opacity', '0.2', '0.4', FILLED],
  ['fill-rule', 'nonzero', 'evenodd', 'g mask path polygon polyline svg use'],
  ['filter', 'url(#f)', 'url(#f2)', ''],
  ['filter', 'url(#f)', 'none', SHOWN],
  ['font-family', 'serif', 'monospace', FONTS],
  ['font-feature-settings', 'normal', '"liga" 0', FONTS],
  ['font-size', '10', '20', FONTS],
  ['font-style', 'normal', 'italic', FONTS],
  ['font-variant-ligatures', 'normal', 'none', FONTS],
  ['font-variation-settings', 'normal', '"wght" 500', FONTS],
  ['font-weight', 'normal', 'bold', FONTS],
  ['letter-spacing', '1', '2', FONTS],
  ['marker', 'url(#k)', 'url(#k2)', ''],
  ['marker', 'url(#k)', 'none', `${MARKED} line`],
  ['marker-end', 'url(#k)', 'url(#k2)', ''],
  ['marker-end', 'url(#k)', 'none', `${MARKED} line`],
  ['marker-mid', 'url(#k)', 'url(#k2)', ''],
  ['marker-mid', 'url(#k)', 'none', MARKED],
  ['marker-start', 'url(#k)', 'url(#k2)', ''],
  ['marker-start', 'url(#k)', 'none', `${MARKED} line`],
  ['mask', 'url(#m)', 'url(#m2)', ''],
  ['mask', 'url(#m)', 'none', SHOWN],
  ['mask-type', 'luminance', 'alpha', 'mask'],
  ['opacity', '0.2', '0.4', SHOWN],
  ['stop-color', 'red', 'blue', 'stop'],
  ['stop-opacity', '0.2', '0.4', 'stop'],
  ['stroke', 'red', 'blue', STROKED],
  ['stroke-dasharray', '1', '2', STROKED],
  ['stroke-dashoffset', '1', '2', STROKED],
  ['stroke-linecap', 'butt', 'round', STROKED],
  ['stroke-linejoin', 'miter', 'round', `g mask path polygon polyline rect ${RUNS} svg use`],
  ['stroke-miterlimit', '2', '3', `g mask path polygon polyline rect ${RUNS} svg use`],
  ['stroke-opacity', '0.2', '0.4', STROKED],
  ['stroke-width', '1', '2', STROKED],
  // A browser reads it where a text chunk starts, which a `<tspan>` alone does not.
  ['text-anchor', 'start', 'middle', 'g svg text'],
  ['text-decoration', 'none', 'underline', FONTS],
  ['transform', 'scale(2)', 'scale(3)', `${SHAPES} clipPath foreignObject g image line svg text use`],
  ['vector-effect', 'none', 'non-scaling-stroke', `${SHAPES} line textPath`],
  ['word-spacing', '1', '2', FONTS],
];
const TAGS =
  'circle clipPath ellipse foreignObject g image line mask path polygon polyline rect stop svg text textPath tspan use';

describe('which element takes which property from its style', () => {
  it.each(TAKEN)('%s', (property, attribute, style, tags) => {
    const key = property.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
    const written = `${property}='${attribute}'`;
    const taken = TAGS.split(' ').filter((tag) => {
      // A nested `<svg>` keeps only what its view takes, so there is nothing of the rest to give way.
      return key in handed(tag, written) && !(key in handed(tag, `${written} style='${property}:${style}'`));
    });
    expect(taken).toStrictEqual(TAGS.split(' ').filter((tag) => tags.split(' ').includes(tag)));
  });
});

/** What `react-native-svg` is handed for the element of the id `t` in a document. */
function target(document: string): Given {
  const seen: Given[] = [];
  const find = (node: XmlAST): void => {
    if (node.props.id === 't') seen.push({ ...node.props });
    for (const child of node.children) if (typeof child !== 'string') find(child);
  };
  parse(`<svg>${document}${DEFS}</svg>`, (root: XmlAST) => {
    find(deviceSafe(root));
    return root;
  });
  return seen.at(-1) ?? {};
}

/**
 * Each thing that must hold for an attribute to give way, alone: a document that
 * holds everything else, and the same one without what breaks it.
 */
describe('what keeps an attribute, each on its own', () => {
  const rect = (style: string, attribute = 'fill="red"'): string => `<rect id="t" ${attribute} style="${style}"/>`;
  const shown = rect('display:inline', 'display="none"');
  const anchored = '<text id="t" text-anchor="end" style="text-anchor:start">a</text>';
  it.each([
    ['a value the table refuses', 'fill', rect('fill:junk'), rect('fill:blue')],
    ['a style a browser cuts elsewhere', 'fill', rect('fill:blue;font-family:a/**/'), rect('fill:blue;font-family:a')],
    ['a neighbour not known', 'fill', rect('fill:blue;some-thing:1'), rect('fill:blue;stroke:red')],
    ['an escape', 'fill', rect('fill:blue;font-family:a\\62'), rect('fill:blue;font-family:a62')],
    ['a direction written in capitals', 'textAnchor', `<g style="Direction:rtl">${anchored}</g>`, `<g>${anchored}</g>`],
    ['a stylesheet', 'fill', `<style>a{}</style>${rect('fill:blue')}`, rect('fill:blue')],
    ['a visibility, for display', 'display', `<g visibility="hidden">${shown}</g>`, `<g>${shown}</g>`],
    ['a visibility in a style', 'display', `<g style="Visibility:hidden">${shown}</g>`, `<g>${shown}</g>`],
    ['a direction, for text-anchor', 'textAnchor', `<g direction="rtl">${anchored}</g>`, `<g>${anchored}</g>`],
    ['a direction in a style', 'textAnchor', `<g style="direction:rtl">${anchored}</g>`, `<g>${anchored}</g>`],
  ])('%s', (_clause, key, kept, given) => {
    expect(target(kept)).toHaveProperty(key);
    expect(target(given)).not.toHaveProperty(key);
  });
});

// What a `url()` or a context paint draws on a device depends on more than this reader checks.
describe('a reference or a context paint beside an attribute', () => {
  const rect = (style: string): string => `<rect id="t" fill="red" style="${style}"/>`;
  it.each([
    ['an id the document does not hold', rect('fill:url(#zz)')],
    ['an id of another kind', rect('fill:url(#c)')],
    ['an id of its own kind', rect('fill:url(#a)')],
    ['a gradient with no stop', `<linearGradient id="g"/>${rect('fill:url(#g)')}`],
    ['an empty pattern', `<pattern id="g"/>${rect('fill:url(#g)')}`],
    ['an id first held by another kind', `<clipPath id="x"/><linearGradient id="x"/>${rect('fill:url(#x)')}`],
    ['a context paint outside a marker', rect('fill:context-fill')],
    ['a context paint inside one', `<marker><g>${rect('fill:context-fill')}</g></marker>`],
    ['a marked reference', rect('fill:url(#a)!important')],
    ['a marked context paint', rect('fill:context-stroke!important')],
  ])('keeps the attribute: %s', (_case, document) => {
    expect(target(document)).toHaveProperty('fill', 'red');
  });

  // With nothing to fall back to, the paint stays the declaration it was, as before.
  it('still takes a reference where no attribute is beside it', () => {
    expect(handed('rect', 'style="fill:red;fill:url(#a)"').style).toHaveProperty('fill', 'url(#a)');
  });

  it.each(['fill:url(#zz)!important', 'fill:context-fill!important', 'fill:red;fill:url(#a) !important'])(
    'leaves %s with no attribute as the library parsed it',
    (style) => {
      expect(handed('rect', `style="${style}"`).style).toHaveProperty('fill', style.slice(style.lastIndexOf(':') + 1));
    },
  );
});

describe('an entity or a bracket in the style', () => {
  it.each([
    '--a:&quot;;fill:red;--b:&quot;',
    '--a:&#34;;fill:red;--b:&#34;',
    '--a:&apos;;fill:red;--b:&apos;',
    '--a:&#40;;fill:red;--b:&#41;',
    '--a:([);fill:red;--b:(])',
    '--a:({);fill:red;--b:(})',
    'fill:red;--a:([x])',
    'fill:red!important;--a:&quot;',
  ])('keeps the attribute beside %s', (style) => {
    expect(handed('rect', `fill="lime" style="${style}"`)).toHaveProperty('fill', 'lime');
  });

  it('reads a bracket in quotes as text', () => {
    expect(handed('rect', `fill="lime" style="fill:red;--a:'[{'"`)).not.toHaveProperty('fill');
  });
});

// A device reads `em`, `rem`, `%` and `pt` by other measures than CSS, and sizes text by a default of its own.
describe('a length in another unit beside an attribute', () => {
  const sizes = ['font-size', 'stroke-width', 'stroke-dasharray', 'letter-spacing', 'word-spacing', 'baseline-shift'];
  const units = ['2em', '2ex', '200%', '1rem', '12pt', '1pc', '1mm', '1cm', '1in', '4q'];
  it.each(sizes.flatMap((property) => units.map((value) => [property, value] as const)))(
    'keeps %s beside %s, marked or not',
    (property, value) => {
      const key = property.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
      for (const mark of ['', '!important']) {
        const given = handed('tspan', `${property}="16" style="${property}:${value}${mark}"`);
        expect(given).toHaveProperty(key);
      }
    },
  );

  it.each(['smaller', 'larger', 'xx-small', 'x-small', 'small', 'medium', 'large', 'x-large', 'xx-large', 'xxx-large'])(
    'keeps font-size beside %s',
    (value) => {
      expect(handed('text', `font-size="32" style="font-size:${value}"`)).toHaveProperty('fontSize', 32);
    },
  );

  it.each(sizes)('takes %s in px', (property) => {
    const key = property.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
    expect(handed('tspan', `${property}="16" style="${property}:20px"`)).not.toHaveProperty(key);
  });

  it.each(['opacity', 'fill-opacity', 'stroke-opacity'])('takes a share for %s, which a device reads', (property) => {
    const key = property.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
    expect(handed('rect', `${property}="1" style="${property}:20%"`)).not.toHaveProperty(key);
  });
});

// Each attribute here changes what the property means, or how a device reads it.
describe('an attribute that changes what a property means', () => {
  const rect = (attributes: string): string =>
    `<rect id="t" ${attributes} transform="translate(-10 -10) scale(2)" style="transform:scale(2)"/>`;
  const text = (around: string, attribute: string, style: string): string =>
    `<g ${around}><text id="t" ${attribute} style="${style}">a</text></g>`;
  it.each([
    ['transform-origin', 'transform', rect('transform-origin="10 10"')],
    ['transform-box', 'transform', rect('transform-box="fill-box"')],
    ['dir above', 'textAnchor', text('dir="rtl"', 'text-anchor="end"', 'text-anchor:start')],
    ['writing-mode above', 'textAnchor', text('writing-mode="tb"', 'text-anchor="end"', 'text-anchor:start')],
    ['unicode-bidi', 'textAnchor', text('unicode-bidi="embed"', 'text-anchor="end"', 'text-anchor:start')],
    ['writing-mode in a style above', 'fontSize', text('style="writing-mode:tb"', 'font-size="9"', 'font-size:20px')],
    ['font above', 'fontSize', text('font="12px serif"', 'font-size="9"', 'font-size:20px')],
    ['font on the element', 'fontWeight', text('', 'font="12px serif" font-weight="100"', 'font-weight:900')],
    ['xml:space above', 'letterSpacing', text('xml:space="preserve"', 'letter-spacing="1"', 'letter-spacing:2px')],
    ['xml:space', 'wordSpacing', text('', 'xml:space="preserve" word-spacing="1"', 'word-spacing:2px')],
  ])('keeps it: %s', (_case, key, document) => {
    expect(target(document)).toHaveProperty(key);
  });

  it('takes a transform where nothing turns it', () => {
    expect(target(rect(''))).not.toHaveProperty('transform');
  });
});

// Inputs of an important declaration that CSS reads by a neighbour.
describe('a mark that may not be CSS’s to honour', () => {
  it.each([
    ['textAnchor', '<text id="t" style="text-anchor:end!important;direction:rtl">a</text>'],
    ['textAnchor', '<g direction="rtl"><text id="t" style="text-anchor:end!important">a</text></g>'],
    ['display', '<g visibility="hidden"><rect id="t" style="display:inline!important"/></g>'],
    ['opacity', '<style>a{}</style><rect id="t" style="opacity:0.5!important"/>'],
    ['opacity', '<rect id="t" style="opacity:0.5!important;some-thing:1"/>'],
  ])('does not hand the %s of %s without its mark', (key, document) => {
    // Kept as written, or dropped where the device cannot read it with the mark.
    expect(String((target(document).style as Given)[key] ?? '!important')).toMatch(/important/);
  });
});

// The attribute still moves the element on a device, so `none` must stay to hide it.
describe('a `transform:none` beside an attribute that stays', () => {
  it.each(['cursor:pointer', 'transform-origin:center', 'visibility:visible', 'translate:1px', 'scale:2'])(
    'stays, beside %s',
    (neighbour) => {
      const given = handed('rect', `transform="translate(60 0)" style="transform:none;${neighbour}"`);
      expect(given.style).toHaveProperty('transform', 'none');
      expect(given).toHaveProperty('transform');
    },
  );

  it('goes with the attribute where both go', () => {
    expect(handed('rect', 'transform="translate(60 0)" style="transform:none"').style).not.toHaveProperty('transform');
  });
});

// Each changes what the property beside it draws.
describe('a sibling property in the style', () => {
  it.each([
    ['transform="translate(-10 -10) scale(2)"', 'transform:scale(2);transform-origin:10px 10px'],
    ['transform="scale(2)"', 'transform:scale(3);transform-box:fill-box;transform-origin:center'],
    ['transform="scale(2)"', 'transform:none;translate:1px'],
    ['transform="scale(2)"', 'transform:none;scale:2'],
    ['transform="scale(2)"', 'transform:none;rotate:5deg'],
    ['transform="scale(2)"', "transform:none;offset-path:path('M0 0H9')"],
    ['mask="url(#m)"', 'mask:none;mask-image:url(#m2)'],
    ['mask="url(#m)"', 'mask:none;-webkit-mask-image:url(#m2)'],
    ['mask="url(#m)"', 'mask:url(#m2);mask-image:none'],
    ['text-anchor="end"', 'text-anchor:start;direction:rtl'],
    ['display="none"', 'display:inline;visibility:hidden'],
    ['fill="red"', "fill:blue;d:path('M0 0H9')"],
  ])('keeps %s beside %s', (attribute, style) => {
    const given = handed('text', `${attribute} style="${style}"`);
    expect({ ...given, style: {} }).toStrictEqual({ ...handed('text', attribute), style: {} });
  });
});

describe('a neighbour that changes nothing drawn', () => {
  it.each([
    '',
    'line-height:2',
    'font-stretch:condensed',
    'paint-order:stroke',
    'enable-background:new',
    'shape-rendering:auto',
    'text-rendering:auto',
    'color-interpolation:sRGB',
    '-webkit-filter:none',
  ])('lets the style win beside `%s`', (neighbour) => {
    expect(handed('rect', `fill="red" style="fill:blue;${neighbour};"`)).not.toHaveProperty('fill');
  });
});

/** What a paint in a `style` hands the library, after an earlier colour or alone. */
const paintOf = (tag: string, property: string, ...values: string[]): unknown =>
  (handed(tag, `style="${values.map((value) => `${property}:${value}`).join(';')}"`).style as Given)[camel(property)];

describe('a reference before a paint the device cannot read', () => {
  // `zz` is nowhere in the document; a device paints a missing one black, a browser paints nothing.
  it.each(['url(#zz)', 'url(#a)', 'context-fill', 'context-stroke'])('is not handed over: %s', (reference) => {
    for (const property of ['fill', 'stroke']) {
      expect(paintOf('rect', property, reference, 'junk')).toBe('junk');
      // The colour before it is no closer to what a browser draws.
      expect(paintOf('rect', property, 'red', reference, 'junk')).toBe('junk');
      expect(paintOf('rect', property, reference, 'blue', 'junk')).toBe('blue');
    }
  });

  it.each(['url(#zz)', 'url(#a)', 'context-fill', 'context-stroke'])('is, where it is the last: %s', (reference) => {
    for (const property of ['fill', 'stroke']) {
      expect(paintOf('rect', property, reference)).toBe(reference);
      expect(paintOf('rect', property, 'red', reference)).toBe(reference);
    }
  });
});

describe('an earlier colour', () => {
  it.each([
    'var(--x,none)',
    'var( --x , NONE )',
    'var(--x)',
    'url(#zz) none',
    'rgb(0 0 0 / 0%)',
    'RGB(0 0 0/0.0%)',
    'hsl(0 0% 0% / 0%)',
    'color(srgb 0 0 0 / 0)',
    'oklch(0.5 0.1 100 / .0)',
  ])('does not stand in for a later paint of nothing: %s', (value) => {
    for (const property of ['fill', 'stroke']) {
      expect(paintOf('rect', property, 'red', value)).not.toBe('red');
      expect(paintOf('rect', property, 'red', value, 'junk')).toBe('junk');
      expect(drawn('rect', handed('rect', `style="${property}:red;${property}:${value}"`))).toStrictEqual(
        drawn('rect', handed('rect', `style="${property}:${value}"`)),
      );
    }
  });

  it.each([
    'junk',
    'var(--x,blue)',
    'rgb(0 0 0 / 1x)',
    'junk(0 0 0 / 0)',
    'rgb(0 / 0)',
    'color(srgb 0 0 0 / 0.5)',
    'color(display-p3 0 0 0)',
    'url(#zz) nonesuch',
  ])('still does for %s', (value) => {
    expect(paintOf('rect', 'fill', 'red', value)).toBe('red');
  });

  // CSS takes no `url()` as a stop colour, so it drops the declaration.
  it('still does for a stop with a reference', () => {
    expect(paintOf('stop', 'stop-color', 'red', 'url(#zz) none')).toBe('red');
  });
});

describe('a font list in a style', () => {
  // The device is handed the first name only, and nothing tells whether it has that font.
  it.each(['NoSuchFont, monospace', "'Open Sans',sans-serif", 'monospace, serif'])('keeps the attribute: %s', (list) => {
    for (const tag of ['text', 'g', 'tspan']) {
      const attribute = 'font-family="monospace"';
      const both = handed(tag, `${attribute} style="font-family:${list}"`);
      expect(both).toHaveProperty('fontFamily', 'monospace');
      expect(drawn(tag, both)).toStrictEqual(drawn(tag, handed(tag, attribute)));
    }
  });

  it('is the library\'s to read with no attribute', () => {
    expect(handed('text', 'style="font-family:NoSuchFont, monospace"').style).toStrictEqual({
      fontFamily: 'NoSuchFont, monospace',
    });
  });
});

describe('a font family that starts with a generic name', () => {
  const kept = (value: string): Given => handed('text', `font-family="Courier" style="font-family:${value}"`);
  it.each([
    'Serif Bold',
    'serif serif',
    'monospace Regular',
    'sans-serif Foo',
    'system-ui Sans',
    'cursive x',
    'fantasy x',
    'math x',
    '-webkit-body x',
    'a, serif b',
  ])('keeps the attribute beside %s', (value) => {
    expect(kept(value)).toHaveProperty('fontFamily', 'Courier');
  });

  it.each([
    'emoji x',
    'fangsong x',
    'ui-serif x',
    'generic x',
    'Foo serif',
    'Arial inherit',
    'inherit Arial',
    'Serifa Bold',
  ])('gives way to %s', (value) => {
    expect(kept(value)).not.toHaveProperty('fontFamily');
  });
});
