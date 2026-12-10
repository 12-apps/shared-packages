/**
 * The sanitiser keeps bold and italic that only a span's style carries
 * (Google Docs marks its runs that way), as the editor's `strong` and `em`,
 * before it drops every inline style (FUT-6594, round 2 of #1260).
 */
import { describe, expect, it } from 'vitest';

import { sanitize } from '../RichTextEditor.sanitize';

const DOCS =
  '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr">' +
  '<span style="font-weight:700">bold</span> <span style="font-style:italic">ital</span> ' +
  '<span style="font-weight:700;font-style:italic">both</span> <span style="font-weight:400">plain</span></p></b>';

describe('Given Google Docs markup with styled spans', () => {
  it('then bold and italic runs become strong, em and strong > em, and the rest stays plain', () => {
    expect(sanitize(DOCS)).toBe(
      '<p><span><strong>bold</strong></span> <span><em>ital</em></span> ' +
        '<span><strong><em>both</em></strong></span> <span>plain</span></p>',
    );
  });
});

describe('Given a span styled bold or italic another way', () => {
  it.each([
    ['font-weight: bold', '<strong>x</strong>'],
    ['font-weight: bolder', '<strong>x</strong>'],
    ['font-weight: 600', '<strong>x</strong>'],
    ['font-weight: 900', '<strong>x</strong>'],
    ['font-style: oblique', '<em>x</em>'],
    ['font: italic bold 12px Arial', '<strong><em>x</em></strong>'],
    ['font: 700 11pt Arial', '<strong>x</strong>'],
  ])('then "%s" keeps its format as %s', (style, inner) => {
    expect(sanitize(`<p><span style="${style}">x</span></p>`)).toBe(`<p><span>${inner}</span></p>`);
  });

  it.each(['font-weight: 500', 'font-weight: normal', 'font-style: normal', 'color: red', 'font: 12px Arial'])(
    'then "%s" adds no format',
    (style) => {
      expect(sanitize(`<p><span style="${style}">x</span></p>`)).toBe('<p><span>x</span></p>');
    },
  );
});
