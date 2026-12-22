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
    ['a line break and indentation as one space', '<text>\n  <a>1</a>\n\t <a>2</a>\n</text>', `<text><a>1</a>${SPACE}<a>2</a></text>`],
    ['one space round a comment', '<text><a>1</a> <!-- c --> <a>2</a></text>', `<text><a>1</a>${SPACE}<!-- c --><a>2</a></text>`],
    ['one inside a tspan', '<text><a>1</a><a> </a><a>2</a></text>', `<text><a>1</a><a>${SPACE}</a><a>2</a></text>`],
    ['none after text that ends in one', '<text><a>1 </a> <a>2</a></text>', '<text><a>1 </a><a>2</a></text>'],
    ['none before text that starts with one', '<text><a>1</a> <a> 2</a></text>', '<text><a>1</a><a> 2</a></text>'],
    ['a space before loose text', '<text><a>1</a> <!---->2</text>', `<text><a>1</a>${SPACE}<!---->2</text>`],
    ['one already in CDATA once', `<text><a>1</a> ${SPACE} <a>2</a></text>`, `<text><a>1</a>${SPACE}<a>2</a></text>`],
    ['one after CDATA text', '<text><![CDATA[1]]> <a>2</a></text>', `<text><![CDATA[1]]>${SPACE}<a>2</a></text>`],
    [
      'every one under xml:space, a break as a space',
      '<g xml:space="preserve"><text> <a>1</a>\r\n\t</text></g>',
      `<g xml:space="preserve"><text>${SPACE}<a>1</a><![CDATA[  ]]></text></g>`,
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
      `<text><a>1</a>${SPACE}<![CDATA[\u00a0]]>${SPACE}<a>2</a></text>`,
    ],
  ])('keeps %s', (_case, body, kept) => {
    expect(keptSpaces(doc(body))).toBe(doc(kept));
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

  it('reads an unfinished document once', () => {
    const open = ['<a "', '<!--', '<![CDATA[', '<?', '<a ', '<text> ', '</'].map((unit) => unit.repeat(40_000));
    const from = performance.now();
    for (const text of open) keptSpaces(`<svg><text>${text}`);
    expect(performance.now() - from).toBeLessThan(2000);
  });
});
