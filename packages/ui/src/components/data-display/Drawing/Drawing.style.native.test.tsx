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

/** What `react-native-svg` is handed for an element. */
function handed(tag: string, attributes: string): Given {
  const seen: Given[] = [];
  parse(`<svg><${tag} ${attributes}/></svg>`, (root: XmlAST) => {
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
  const all = { extracted: props.extract({}, given), font: text.extractFont(merged) };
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

const PAINTS = ['red', 'none', 'currentColor', 'url(#a)', 'rgb(100%, 0%, 0%)', 'hsl(0, 100%, 50%)'];
const NO_PAINT = ['junk', '#12', 'color(display-p3 1 0 0)', 'oklch(0.5 0.1 100)', 'var(--x, #f00)', 'inherit', 'url("#a")', 'none ', 'red icc-color(x)'].filter(
  (value) => value === value.trim(),
);

const ROWS: Row[] = [
  { property: 'fill', attribute: '#2f6f4e', wins: PAINTS, unread: NO_PAINT },
  { property: 'stroke', attribute: '#2f6f4e', wins: PAINTS, unread: NO_PAINT },
  { property: 'color', attribute: '#2f6f4e', wins: ['red'], unread: ['junk', 'currentColor', 'inherit'] },
  { property: 'opacity', attribute: '0.5', wins: ['0.25', '20%'], unread: ['junk', 'inherit'] },
  { property: 'fill-opacity', attribute: '0.5', wins: ['0.25', '20%'], unread: ['junk'] },
  { property: 'stroke-opacity', attribute: '0.5', wins: ['0.25'], unread: ['junk'] },
  { property: 'fill-rule', attribute: 'evenodd', wins: ['nonzero'], unread: ['junk', 'inherit'] },
  { property: 'clip-rule', attribute: 'evenodd', wins: ['nonzero'], unread: ['junk'] },
  { property: 'stroke-width', attribute: '2', wins: ['6'], unread: ['thick', 'inherit'] },
  { property: 'stroke-dasharray', attribute: '4 2', wins: ['1 1', 'none'], unread: ['x', '-1 2'] },
  { property: 'stroke-dashoffset', attribute: '2', wins: ['5'], unread: ['2px', 'junk'], with: 'stroke-dasharray="4 2"' },
  { property: 'stroke-linecap', attribute: 'round', wins: ['square'], unread: ['junk'] },
  { property: 'stroke-linejoin', attribute: 'round', wins: ['bevel'], unread: ['arcs'] },
  { property: 'stroke-miterlimit', attribute: '2', wins: ['8'], unread: ['junk', '0'] },
  { property: 'vector-effect', attribute: 'non-scaling-stroke', wins: ['none'], unread: ['junk'] },
  { property: 'clip-path', attribute: 'url(#a)', wins: ['url(#b)'], unread: ['inset(50%)', 'url("#b")'] },
  { property: 'mask', attribute: 'url(#a)', wins: ['url(#b)'], unread: ['junk'] },
  { property: 'filter', attribute: 'url(#a)', wins: ['url(#b)'], unread: ['blur(2px)'] },
  { property: 'marker-start', attribute: 'url(#a)', wins: ['url(#b)'], unread: ['junk'] },
  { property: 'marker-mid', attribute: 'url(#a)', wins: ['url(#b)'], unread: ['junk'] },
  { property: 'marker-end', attribute: 'url(#a)', wins: ['url(#b)'], unread: ['junk'] },
  { property: 'display', attribute: 'none', wins: ['inline'], unread: ['junk'] },
  { property: 'transform', attribute: 'translate(30 0)', wins: ['translate(0 20)', 'rotate(45) scale(2, 3)', 'none'], unread: ['rotate(45deg)', 'translate(10px, 5px)', 'translate(1,,2)', 'junk'] },
  { tag: 'g', property: 'font-size', attribute: '12', wins: ['20'], unread: ['huge'] },
  { tag: 'g', property: 'font-weight', attribute: 'bold', wins: ['100'], unread: ['heavy'] },
  { tag: 'g', property: 'font-style', attribute: 'italic', wins: ['normal'], unread: ['slanted'] },
  { tag: 'g', property: 'font-family', attribute: 'serif', wins: ['monospace'], unread: ['var(--f)', 'inherit'] },
  { tag: 'g', property: 'font-feature-settings', attribute: 'liga', wins: ['kern'], unread: ['inherit'] },
  { tag: 'g', property: 'font-variation-settings', attribute: 'wght', wins: ['wdth'], unread: ['unset'] },
  { tag: 'g', property: 'font-variant-ligatures', attribute: 'none', wins: ['normal'], unread: ['some'] },
  { tag: 'g', property: 'text-anchor', attribute: 'middle', wins: ['end'], unread: ['centre'] },
  { tag: 'g', property: 'text-decoration', attribute: 'underline', wins: ['line-through'], unread: ['wavy'] },
  { tag: 'g', property: 'letter-spacing', attribute: '1', wins: ['2'], unread: ['1ex'] },
  { tag: 'g', property: 'word-spacing', attribute: '1', wins: ['2'], unread: ['wide'] },
  { tag: 'g', property: 'kerning', attribute: '1', wins: ['2'], unread: ['auto'] },
  { tag: 'tspan', property: 'alignment-baseline', attribute: 'hanging', wins: ['middle'], unread: ['auto'] },
  { tag: 'tspan', property: 'baseline-shift', attribute: 'sub', wins: ['super'], unread: ['up'] },
  { tag: 'tspan', property: 'inline-size', attribute: '10', wins: ['20'], unread: ['1ex'] },
  { tag: 'stop', property: 'stop-color', attribute: '#2f6f4e', wins: ['red'], unread: ['junk', 'color(display-p3 1 0 0)', 'currentColor', 'inherit'] },
  { tag: 'stop', property: 'stop-opacity', attribute: '0.5', wins: ['0.25'], unread: ['junk'] },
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
    expect(drawn(tag, both)).toStrictEqual(drawn(tag, handed(tag, `${row.with ?? ''} style='${row.property}:${value}'`)));
    expect(drawn(tag, both)).not.toStrictEqual(drawn(tag, handed(tag, written(row, row.attribute))));
  });

  it.each(cases('unread'))('stays: %s: %s', (_property, value, row) => {
    const tag = row.tag ?? 'rect';
    const both = handed(tag, written(row, row.attribute, value));
    expect(both).toHaveProperty(camel(row.property));
    expect(both.style).not.toHaveProperty(camel(row.property));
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
    expect(both).toStrictEqual({ ...handed(tag, `${property}="${attribute}"`), style: {} });
  });

  it('leaves the style alone where there is no attribute to protect', () => {
    expect(handed('rect', 'style="width:10px;visibility:hidden"').style).toStrictEqual({
      width: '10px',
      visibility: 'hidden',
    });
    expect(handed('mask', 'style="mask-type:alpha"').style).toStrictEqual({ maskType: 'alpha' });
  });

  // The library takes the attribute of this one first.
  it('gives way on a mask type it can read', () => {
    expect(handed('mask', 'mask-type="luminance" style="mask-type:alpha"')).toStrictEqual({
      style: { maskType: 'alpha' },
    });
    expect(handed('mask', 'mask-type="alpha" style="mask-type:junk"')).toStrictEqual({ maskType: 'alpha', style: {} });
  });
});
