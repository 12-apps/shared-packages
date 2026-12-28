import { render } from '@testing-library/react';
import * as React from 'react';
import { parse } from 'react-native-svg';
import type { XmlAST } from 'react-native-svg';
import { describe, expect, it, vi } from 'vitest';

import { deviceSafe } from './Drawing.device';
import { Drawing } from './Drawing.native';

/** The library's own parser, with what would be drawn kept instead of drawn. */
const drawn = vi.hoisted(() => vi.fn<(ast: XmlAST) => void>());
vi.mock('react-native-svg', async (original) => ({
  ...(await original<typeof import('react-native-svg')>()),
  SvgAst: ({ ast }: { ast: XmlAST }) => {
    drawn(ast);
    return null;
  },
}));

/** The attributes of the root's first child, after `change` has had the document. */
function firstChild(element: string, change: (root: XmlAST) => XmlAST): Record<string, unknown> {
  const seen: Record<string, unknown>[] = [];
  parse(`<svg>${element}</svg>`, (root: XmlAST) => {
    const child = change(root).children[0];
    if (typeof child === 'object') seen.push({ ...child.props });
    return root;
  });
  return seen[0] ?? {};
}

/** What `react-native-svg` would get. */
const handed = (element: string): Record<string, unknown> => firstChild(element, deviceSafe);

/** Text that Android parses with no catch: each bad value here would end the app. */
describe('what reaches the device', () => {
  it.each([
    ['a path', '<path d="garbage"/>', { d: '' }],
    ['a path that is one number', '<path d="5"/>', { d: '' }],
    ['a polygon', '<polygon points="0,0 1,1 x"/>', { points: '0 0 1 1' }],
    ['a polyline of one number', '<polyline points="5"/>', { points: '' }],
    ['lengths', '<rect x="1 2" y="ten" width="2vw" height="auto" rx="auto" stroke-width="inherit"/>', {}],
    ['a gradient', '<linearGradient x1="a" y2="1vw" id="g"/>', { id: 'g' }],
    ['dashes', '<line stroke-dasharray="4 x"/>', {}],
    ['negative dashes', '<line stroke-dasharray="4 -1"/>', {}],
    ['font values', '<g font-size="huge" letter-spacing="1ex" font-weight="heavy" font-style="slanted"/>', {}],
    ['text keywords', '<text text-anchor="centre" text-decoration="wavy" alignment-baseline="auto"/>', {}],
    ['a text shift', '<text baseline-shift="up" vertical-align="middle" textLength="-1"/>', {}],
    ['a text path', '<textPath method="bend" spacing="wide" side="top" mid-line="soft" startOffset="x"/>', {}],
    ['a marker', '<marker orient="up" markerUnits="1" refX="center"/>', {}],
    ['a turn that is no number', '<text rotate="x"/>', {}],
    ['a ligature keyword', '<text font-variant-ligatures="some"/>', {}],
    ['a length adjustment', '<text lengthAdjust="stretch"/>', {}],
    ['an edge mode', '<feGaussianBlur edgeMode="mirror"/>', {}],
    [
      'lengths ending in a non-breaking space',
      '<rect width="5px\u00a0" stroke-width="1px\u00a0" font-size="12px\u00a0"/>',
      {},
    ],
    ['points outside what a float holds', '<polygon points="0 0 1 1 1e99 2"/>', { points: '0 0 1 1' }],
    ['what assistive technology reads', '<g accessible="true" testID="1" accessibility-label="2"/>', {}],
    ['event handlers', '<g onClick="go()" on-press="1" onLayout="1"/>', {}],
    ['view props on an offset', '<feOffset border-color="red" hit-slop="1" in1="2"/>', {}],
    ['view props on a nested svg', '<svg border-color="red" hit-slop="1" min-x="2"/>', {}],
    ['view props a nested svg shares a name with', '<svg overflow="1" direction="2" display="7"/>', {}],
    ['filters', '<filter filterUnits="box" primitiveUnits="1"/>', {}],
    ['a blend', '<feBlend mode="overlay"/>', {}],
    ['a colour matrix', '<feColorMatrix type="tint"/>', {}],
    ['a composite', '<feComposite operator="lighter"/>', {}],
    ['attributes with no safe value', '<g pointer-events="visiblePainted" matrix="1 0 0 1 0 0"/>', {}],
  ])('drops or cuts %s', (_case, element, expected) => {
    expect(handed(element)).toStrictEqual(expected);
  });

  it('hands on as text the names the device casts to text', () => {
    expect(handed('<feBlend in="1" in2="2" result="3" href="4" xlink:href="5"/>')).toStrictEqual({
      in: '1',
      in2: '2',
      result: '3',
      href: '4',
      xlinkHref: '5',
    });
  });

  it.each([
    ['orient="auto-start-reverse"', { orient: 'auto' }],
    ['orient="45deg"', { orient: '45' }],
    ['orient="0.5turn"', { orient: '180' }],
    ['orient="100grad"', { orient: '90' }],
    ['width="2rem"', { width: '32px' }],
    ['width="8Q"', { width: '2mm' }],
    ['width="24PX"', { width: '24px' }],
    ['x="1rem"', { x: '16px' }],
    ['stroke-dasharray="1rem 2PX"', { strokeDasharray: '16px 2px' }],
    ['font-size="x-large"', { fontSize: '24' }],
    ['font-size="smaller"', { fontSize: '0.83em' }],
    ['font-style="oblique 10deg"', { fontStyle: 'oblique' }],
    ['text-decoration="underline overline"', { textDecoration: 'underline' }],
    ['orient="1.5rad"', { orient: String(1.5 * (180 / Math.PI)) }],
    ['orient="45GRAD"', { orient: '40.5' }],
    ['font-size="xx-small"', { fontSize: '9' }],
    ['font-size="x-small"', { fontSize: '10' }],
    ['font-size="small"', { fontSize: '13' }],
    ['font-size="medium"', { fontSize: '16' }],
    ['font-size="large"', { fontSize: '18' }],
    ['font-size="xx-large"', { fontSize: '32' }],
    ['font-size="xxx-large"', { fontSize: '48' }],
    ['font-size="larger"', { fontSize: '1.2em' }],
  ])('rewrites %s to what the device draws', (attribute, expected) => {
    expect(handed(`<marker ${attribute}/>`)).toStrictEqual(expected);
  });

  it('rewrites the units a text takes per glyph', () => {
    expect(handed('<text x="1rem 2rem" y="10PX"/>')).toStrictEqual({ x: '16px 32px', y: '10px' });
  });

  it('checks a style as it does the attributes', () => {
    expect(handed('<rect style="stroke-width: thick; fill: red"/>')).toStrictEqual({ style: { fill: 'red' } });
  });

  it.each([
    '<rect x="-1.5e2" y="50%" width="3em" height="2ex" rx=".5pt" stroke-width="1px" stroke-dasharray="4, 2"/>',
    '<text x="1 2 3" y="1,2" dx="1em 2%" rotate="0 45" font-size="12px" font-weight="700" text-anchor="middle"/>',
    '<textPath method="align" spacing="exact" side="right" mid-line="sharp" startOffset="50%"/>',
    '<marker orient="auto" markerWidth="3"/>',
    '<stop type="anything" mode="x"/>',
    '<feOffset x="0" y="0" width="5" height="5" result="a" in="b" dx="1" dy="2" id="c"/>',
    '<svg viewBox="0 0 1 1" width="5" height="5" fill="red" opacity="0.5" transform="scale(2)" id="n"/>',
    '<svg x="14.4" y="14.4" overflow="visible" visibility="hidden" direction="rtl" dominant-baseline="hanging"/>',
    '<svg clip="rect(0 1 1 0)" clip-path="url(#c)" clip-rule="evenodd" mask="url(#m)" filter="url(#f)" background="red"/>',
    '<svg marker="url(#a)" marker-start="url(#a)" marker-mid="url(#a)" marker-end="url(#a)"/>',
    '<svg writing-mode="tb" paint-order="stroke" shape-rendering="crispEdges" text-rendering="auto" xml:space="preserve"/>',
    '<svg color-interpolation="linearRGB" style="mask: url(#m); clip-path: url(#c); filter: url(#f)"/>',
  ])('leaves %s as written', (element) => {
    const written = firstChild(element, (root) => root);
    expect(handed(element)).toStrictEqual(written);
  });

  it.each([
    ['<svg overflow="auto"/>', { overflow: 'visible' }],
    ['<svg overflow="inherit"/>', { overflow: 'visible' }],
    ['<svg overflow="initial"/>', { overflow: 'visible' }],
    ['<svg overflow="unset"/>', { overflow: 'visible' }],
    ['<svg style="overflow: auto"/>', { style: { overflow: 'visible' } }],
    ['<svg style="overflow: VISIBLE"/>', { style: { overflow: 'visible' } }],
    ['<svg overflow="Hidden"/>', { overflow: 'hidden' }],
  ])('keeps what %s shows on the web', (element, expected) => {
    expect(handed(element)).toStrictEqual(expected);
  });

  it.each([
    ['<svg style="opacity: .3"/>', { style: { opacity: 0.3 } }],
    ['<svg style="opacity: 50%"/>', { style: { opacity: 0.5 } }],
    ['<svg style="opacity: half"/>', { style: {} }],
  ])('hands the view of %s a number', (element, expected) => {
    expect(handed(element)).toStrictEqual(expected);
  });

  it.each(['overflow="visible"', 'style="overflow: visible"'])('keeps the root in its box, whatever %s says', (attribute) => {
    const root = parse(`<svg ${attribute}/>`, deviceSafe);
    expect(root?.props).not.toHaveProperty('overflow');
    expect(root?.props).not.toHaveProperty('style.overflow');
  });

  it('keeps a root opacity attribute when its style says none', () => {
    const root = parse('<svg opacity="0.5" style="fill: red"/>', deviceSafe);
    expect(root?.props).toMatchObject({ opacity: 0.5 });
  });

  it('hands a root its style opacity once, over its attribute', () => {
    const root = parse('<svg opacity="0.2" style="opacity: .5"/>', deviceSafe);
    expect(root?.props).toMatchObject({ opacity: 0.5 });
    expect(root?.props).not.toHaveProperty('style.opacity');
  });

  it('reads a line break written as a reference as the space it is', () => {
    expect(handed('<path d="M0 0&#10;&#x9;L1 1"/>')).toStrictEqual({ d: 'M0 0  L1 1' });
    expect(handed('<polygon points="0,0&#10;1,1"/>')).toStrictEqual({ points: '0 0 1 1' });
  });

  it.each([
    ['<text font-size="28" style="font-size: 40px"/>', { style: { fontSize: '40px' } }],
    ['<g fill="red" stroke="blue" style="fill: green"/>', { stroke: 'blue', style: { fill: 'green' } }],
    ['<tspan fill-opacity="0.2" style="fill-opacity: 1"/>', { style: { fillOpacity: '1' } }],
    ['<rect fill="red" style="fill: green !important"/>', { style: { fill: 'green' } }],
    ['<rect stroke-width="1" style="stroke-width: 5px ! IMPORTANT "/>', { style: { strokeWidth: '5px' } }],
  ])('draws %s as its style says, as a browser does', (element, expected) => {
    expect(handed(element)).toStrictEqual(expected);
  });

  it('reads a long run of spaces in a style value once', { timeout: 2000 }, () => {
    const value = `a${' '.repeat(200_000)}b`;
    expect(handed(`<text style="font-family: ${value}"/>`)).toStrictEqual({ style: { fontFamily: value } });
  });

  it.each([
    ['a value the rules drop', '<rect stroke-width="2" style="stroke-width: thick"/>', { strokeWidth: 2, style: {} }],
    ['an empty value', '<rect fill="red" style="fill: "/>', { fill: 'red', style: { fill: '' } }],
    ['another property', '<rect fill="red" style="stroke: blue"/>', { fill: 'red', style: { stroke: 'blue' } }],
    ['a name CSS does not read', '<text font-size="28" style="fontSize: 40px"/>', { fontSize: 28, style: { fontSize: '40px' } }],
  ])('keeps the attribute under %s', (_case, element, expected) => {
    expect(handed(element)).toStrictEqual(expected);
  });

  it.each([
    '<rect ref="a"/>',
    '<rect key="a"/>',
    '<rect dangerouslySetInnerHTML="a"/>',
  ])('drops React own name in %s', (element) => {
    expect(handed(element)).toStrictEqual({});
  });

  it('drops React own names from a style too', () => {
    expect(handed('<rect style="ref: a; key: b; dangerouslySetInnerHTML: c; fill: red"/>')).toStrictEqual({
      style: { fill: 'red' },
    });
  });

  it('keeps a number as a font name, which the library splits as text', () => {
    expect(handed('<text font-family="123"/>')).toStrictEqual({ fontFamily: '123' });
  });
});

describe('Drawing (native) on its way to the device', () => {
  it('hands react-native-svg the document already checked', () => {
    const svg = '<svg viewBox="0 0 9 9"><path d="M0 0L1 1x"/><rect width="ten" height="5"/></svg>';
    render(<Drawing svg={svg} width={32} height={32} />);
    const children = drawn.mock.lastCall?.[0].children;
    expect(children).toMatchObject([{ props: { d: 'M0 0L1 1' } }, { props: { height: 5 } }]);
    expect(children?.[1]).not.toHaveProperty('props.width');
  });
});
