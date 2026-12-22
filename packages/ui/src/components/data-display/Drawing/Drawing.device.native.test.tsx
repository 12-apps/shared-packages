import { parse } from 'react-native-svg';
import type { XmlAST } from 'react-native-svg';
import { describe, expect, it } from 'vitest';

import { deviceSafe } from './Drawing.device';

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
    ['lengths', '<rect x="1 2" y="ten" width="2rem" height="auto" rx="auto" stroke-width="inherit"/>', {}],
    ['a gradient', '<linearGradient x1="a" y2="1vw" id="g"/>', { id: 'g' }],
    ['dashes', '<line stroke-dasharray="4 x"/>', {}],
    ['negative dashes', '<line stroke-dasharray="4 -1"/>', {}],
    ['font values', '<g font-size="large" letter-spacing="1ex" font-weight="heavy" font-style="slanted"/>', {}],
    ['text keywords', '<text text-anchor="centre" text-decoration="wavy" alignment-baseline="auto"/>', {}],
    ['a text shift', '<text baseline-shift="up" vertical-align="middle" textLength="-1"/>', {}],
    ['a text path', '<textPath method="bend" spacing="wide" side="top" mid-line="soft" startOffset="x"/>', {}],
    ['a marker', '<marker orient="45deg" refX="center"/>', {}],
    ['filters', '<filter filterUnits="box" primitiveUnits="1"/>', {}],
    ['a blend', '<feBlend mode="overlay"/>', {}],
    ['a colour matrix', '<feColorMatrix type="tint"/>', {}],
    ['a composite', '<feComposite operator="lighter"/>', {}],
    ['attributes with no safe value', '<g pointer-events="visiblePainted" matrix="1 0 0 1 0 0"/>', {}],
  ])('drops or cuts %s', (_case, element, expected) => {
    expect(handed(element)).toStrictEqual(expected);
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
  ])('leaves %s as written', (element) => {
    const written = firstChild(element, (root) => root);
    expect(handed(element)).toStrictEqual(written);
  });

  it('reads a line break written as a reference as the space it is', () => {
    expect(handed('<path d="M0 0&#10;&#x9;L1 1"/>')).toStrictEqual({ d: 'M0 0  L1 1' });
  });

  it('keeps a number as a font name, which the library splits as text', () => {
    expect(handed('<text font-family="123"/>')).toStrictEqual({ fontFamily: '123' });
  });
});
