import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Drawing } from './Drawing.native';
import { keptSpaces } from './Drawing.spaces';

const SPACE = '<![CDATA[ ]]>';
const doc = (body: string) => `<svg viewBox="0 0 99 99">${body}</svg>`;

describe('Drawing (native) and the white space in a text', () => {
  it('draws the space between two tspans', () => {
    render(<Drawing svg={doc('<text y="20"><tspan>Mesa</tspan> <tspan>4</tspan></text>')} width={32} height={32} />);
    expect(screen.getByTestId('drawing').querySelector('text')?.textContent).toBe('Mesa 4');
  });

  it.each([
    [
      'the space written before a preserved run, at the end of the text',
      '<text><a>1 </a><a xml:space="preserve">2</a></text>',
      '<text><a>1 </a><a xml:space="preserve">2</a></text>',
    ],
    [
      'a line break and indentation as one space',
      '<text>\n  <a>1</a>\n\t <a>2</a>\n</text>',
      `<text><a>1</a>${SPACE}<a>2</a></text>`,
    ],
    [
      'one space round a comment',
      '<text><a>1</a> <!-- c --> <a>2</a></text>',
      `<text><a>1</a>${SPACE}<!-- c --><a>2</a></text>`,
    ],
    ['one inside a tspan', '<text><a>1</a><a> </a><a>2</a></text>', `<text><a>1</a><a>${SPACE}</a><a>2</a></text>`],
    ['none after text that ends in one', '<text><a>1 </a> <a>2</a></text>', '<text><a>1 </a><a>2</a></text>'],
    ['none before text that starts with one', '<text><a>1</a> <a> 2</a></text>', '<text><a>1</a><a> 2</a></text>'],
    ['a space before loose text', '<text><a>1</a> <!---->2</text>', `<text><a>1</a>${SPACE}<!---->2</text>`],
    ['one already in CDATA once', `<text><a>1</a> ${SPACE} <a>2</a></text>`, `<text><a>1</a>${SPACE}<a>2</a></text>`],
    ['one after CDATA text', '<text><![CDATA[1]]> <a>2</a></text>', `<text><![CDATA[1]]>${SPACE}<a>2</a></text>`],
    [
      'every one under xml:space, a break as a space',
      '<text xml:space="preserve"> <a>1</a>\r\n\t</text>',
      `<text xml:space="preserve">${SPACE}<a>1</a><![CDATA[  ]]></text>`,
    ],
    [
      'collapsed under an ancestor of the text, where a browser does not count it',
      '<g xml:space="preserve"><text> <a>1</a>\r\n\t</text></g>',
      '<g xml:space="preserve"><text><a>1</a></text></g>',
    ],
    [
      'collapsed by a value that is not preserve',
      '<text xml:space="preserve"><a xml:space="other"> <b>1</b> </a></text>',
      '<text xml:space="preserve"><a xml:space="other"><b>1</b></a></text>',
    ],
    [
      'collapsed where another attribute only quotes it',
      '<text data-x=\' xml:space="preserve"\'> <a>1</a> </text>',
      '<text data-x=\' xml:space="preserve"\'><a>1</a></text>',
    ],
    [
      'kept in a tspan under a text that says preserve',
      '<text xml:space="preserve"><a> <b>1</b> </a></text>',
      `<text xml:space="preserve"><a>${SPACE}<b>1</b><![CDATA[ ]]></a></text>`,
    ],
    [
      'kept by a value in single quotes',
      "<text xml:space='preserve'> <a>1</a></text>",
      `<text xml:space='preserve'>${SPACE}<a>1</a></text>`,
    ],
    [
      'collapsed by an attribute that only ends like xml:space',
      '<text data-space="preserve"> <a>1</a> </text>',
      '<text data-space="preserve"><a>1</a></text>',
    ],
    [
      'the default again where a tspan says so',
      '<text xml:space="preserve"><a xml:space="default"> <b>1</b> </a></text>',
      '<text xml:space="preserve"><a xml:space="default"><b>1</b></a></text>',
    ],
    ['a non-breaking space', '<text><a>1</a>\u00a0<a>2</a></text>', '<text><a>1</a><![CDATA[\u00a0]]><a>2</a></text>'],
    [
      'a space each side of a non-breaking one',
      '<text><a>1</a> \u00a0 <a>2</a></text>',
      '<text><a>1</a><![CDATA[ \u00a0 ]]><a>2</a></text>',
    ],
    [
      'the space round a title',
      '<text><a>1</a> <title>x y</title> <a>2</a></text>',
      `<text><a>1</a>${SPACE}<title>x y</title><a>2</a></text>`,
    ],
    [
      'the space between tspans that hold a title',
      '<text><a><title>x</title>1</a> <a><desc>y</desc>2</a></text>',
      `<text><a><title>x</title>1</a>${SPACE}<a><desc>y</desc>2</a></text>`,
    ],
    [
      'both spaces of three tspans round metadata',
      '<text><a>1</a> <a>2<metadata>m</metadata></a> <a>3</a></text>',
      `<text><a>1</a>${SPACE}<a>2<metadata>m</metadata></a>${SPACE}<a>3</a></text>`,
    ],
    ['letters over two lines', '<text>\n  Mesa\n  4\n</text>', '<text>Mesa 4</text>'],
    ['a run split by CDATA', '<text>Mesa \n <![CDATA[\n 4\n]]>\n</text>', '<text>Mesa <![CDATA[4]]></text>'],
    ['one space between text and tspans', '<text><a>1</a>\n  e\n  <a>2</a></text>', '<text><a>1</a> e <a>2</a></text>'],
    ['no space at the end of a tspan that ends the text', '<text><a>1 \n</a>\n</text>', '<text><a>1</a></text>'],
    [
      'each line of a preserved text',
      '<text xml:space="preserve">a\n  b </text>',
      '<text xml:space="preserve">a\n  b </text>',
    ],
  ])('keeps %s', (_case, body, kept) => {
    expect(keptSpaces(doc(body))).toBe(doc(kept));
  });

  const P = (run: string) => `<tspan xml:space="preserve">${run}</tspan>`;
  const T = (run: string) => `<tspan>${run}</tspan>`;
  const C = (spaces: number) => `<![CDATA[${' '.repeat(spaces)}]]>`;
  // Each as long as Chromium draws it: a preserved run swallows none of the white space after it.
  it.each([
    [`a ${P(' b ')} c`, 'a  b  c'],
    [`ab ${P(' ')} a  b `, 'ab   a b'],
    [`${P(`   ${C(2)}`)}${C(3)}`, ' '.repeat(5)],
    [`${P(C(3))}<tspan>   </tspan>`, ' '.repeat(3)],
    [`${P(' a  b ')}   <title>a bx</title>`, ' a  b '],
    [`<tspan>${P('  ')}</tspan>\n ab\n cd `, '   ab cd'],
    [`${P('ab ')}    a  b ${C(3)}a b`, 'ab  a b a b'],
    [`${T('a')} ${P(' b')}`, 'a  b'],
    [`${P('a')} ${P(' b')}`, 'a  b'],
    [`${T('a')} ${P('  b')}`, 'a   b'],
    [`${P('a ')} ${P(' b')}`, 'a   b'],
    [`${T('a')} ${P(' ')}${T('b')}`, 'a  b'],
    [`${P('a')} ${P(' ')}${P('b')}`, 'a  b'],
    [`${T('a')} ${P('<![CDATA[ b]]>')}`, 'a  b'],
    [`${P('a')} <title/>${P(' b')}`, 'a  b'],
    [`${T('a')} ${P(' ')}`, 'a  '],
    [`${P('a')} ${P(' ')}`, 'a  '],
  ])('draws %j beside preserved runs', (body, drawn) => {
    const shown = keptSpaces(doc(`<text>${body}</text>`))
      .replace(/<title>.*?<\/title>/g, '')
      .replace(/<!\[CDATA\[(.*?)\]\]>|<[^>]*>/g, '$1');
    expect(shown).toBe(drawn);
  });

  it.each([
    [
      'the space before a preserved run',
      '<text><tspan>a</tspan> <tspan xml:space="preserve">b</tspan></text>',
      `<text><tspan>a</tspan>${SPACE}<tspan xml:space="preserve">b</tspan></text>`,
    ],
    ['a > in single quotes', "<text><tspan x='>'> a  b</tspan></text>", "<text><tspan x='>'>a b</tspan></text>"],
    ['a processing instruction', '<text>a<?p <text> ?> b</text>', '<text>a<?p <text> ?> b</text>'],
    ['a bare slash in a tag', '<text x=a/b> a  b </text>', '<text x=a/b>a b</text>'],
    ['an open CDATA', '<text>a <![CDATA[ b', '<text>a <![CDATA[ b'],
    ['a text after a text', '<text>a</text><text> b</text>', '<text>a</text><text>b</text>'],
  ])('reads %s', (_case, body, kept) => {
    expect(keptSpaces(doc(body))).toBe(doc(kept));
  });

  it('starts the next text without the space the last one ended on', () => {
    expect(keptSpaces(doc('<text><a>A</a> </text><text><a>B</a></text>'))).toBe(
      doc('<text><a>A</a></text><text><a>B</a></text>'),
    );
  });

  it.each([
    ['letters after a <', `<svg><text>${'<'}${'a'.repeat(200_000)}`],
    ['spaces between two non-breaking ones', `<svg><text>\u00a0${' '.repeat(200_000)}\u00a0</text></svg>`],
    ['a long name with no value', `<svg><text ${'a'.repeat(200_000)}>a</text></svg>`],
    ['long spaces after a name with no value', `<svg><text a${' '.repeat(200_000)}>a</text></svg>`],
  ])('reads %s once', { timeout: 2000 }, (_case, markup) => {
    expect(keptSpaces(markup).length).toBeGreaterThan(0);
  });

  // Only broken markup glues an attribute to the quote before it, and the parser reads it.
  it('reads xml:space glued to the value before it', () => {
    const text = '<text x="1"xml:space="preserve">  a  </text>';
    expect(keptSpaces(doc(text))).toBe(doc(text));
  });

  it.each([
    ['between shapes', '<g> <rect/>\n <rect/> </g>'],
    ['between two texts', '<text>1</text> <text>2</text>'],
    ['after a text', '<g><text><a>1</a></text> <rect/></g>'],
    ['after an empty text', '<text/> <rect/>'],
    ['in a title inside a text', '<text><title> <b/> </title></text>'],
  ])('adds nothing %s', (_case, body) => {
    expect(keptSpaces(doc(body))).toBe(doc(body));
  });

  it.each(['<a "', '<!--', '<![CDATA[', '<?', '<a ', '<text> ', '</'])(
    'reads an unfinished %s once',
    { timeout: 2000 },
    (unit) => {
      const markup = `<svg><text>${unit.repeat(40_000)}`;
      expect(keptSpaces(markup)).toContain(unit.trimEnd());
    },
  );
});
