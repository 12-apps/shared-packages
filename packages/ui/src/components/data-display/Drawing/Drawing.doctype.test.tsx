import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Drawing } from './Drawing';
import { svgDocument } from './Drawing.markup';

/** The head Adobe Illustrator writes: the namespaces are entities the DOCTYPE declares. */
const EXPORT = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [
  <!ENTITY ns_svg "http://www.w3.org/2000/svg">
  <!ENTITY ns_xlink 'http://www.w3.org/1999/xlink'>
]>
<svg version="1.1" xmlns="&ns_svg;" xmlns:xlink="&ns_xlink;" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`;

const declaring = (subset: string, body: string) => `<!DOCTYPE svg [${subset}]><svg>${body}</svg>`;
const bodyOf = (text: string) => />([\s\S]*)<\/svg>$/.exec(svgDocument(text) ?? '')?.[1];

describe('Drawing (web) with entities its DOCTYPE declares', () => {
  it('hands the browser a document that parses, the entities written out', () => {
    render(<Drawing svg={EXPORT} width={32} height={32} />);
    const src = screen.getByTestId('drawing').getAttribute('src') ?? '';
    const parsed = new DOMParser().parseFromString(
      decodeURIComponent(src.slice(src.indexOf(',') + 1)),
      'image/svg+xml',
    );
    expect(parsed.getElementsByTagName('parsererror')).toHaveLength(0);
    expect(parsed.documentElement.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(parsed.getElementsByTagName('rect')).toHaveLength(1);
  });

  it('writes an entity with a quote as it is, in quotes it cannot end', () => {
    const subset = `<!ENTITY who 'say "hi"'><!ENTITY it "it's">`;
    const body = bodyOf(declaring(subset, `<text aria-label="&who;" data-a='&it;'>&who; &it;</text>`));
    expect(body).toContain(`aria-label='say "hi"'`);
    expect(body).toContain(`data-a="it's"`);
    expect(body).toContain(`>say "hi" it's<`);
  });

  it('escapes the quote only where the attribute already holds both', () => {
    const subset = `<!ENTITY d '"'><!ENTITY s "'">`;
    const body = `<text a="&d;&s;" b='&s;&d;' style="font-family: &d;a&d;; x: &s;"/>`;
    const written = bodyOf(declaring(subset, body));
    expect(written).toContain(`a="&quot;'"`);
    expect(written).toContain(`b='&apos;"'`);
    expect(written).toContain(`style="font-family: &quot;a&quot;; x: '"`);
  });

  it('keeps a style whose value holds both quotes meaning what it did', () => {
    const body = `<text style="font-family:&s;Bob's Font&s;,monospace;fill:red">Wi</text>`;
    render(<Drawing svg={declaring(`<!ENTITY s '"'>`, body)} width={32} height={32} />);
    const src = screen.getByTestId('drawing').getAttribute('src') ?? '';
    const parsed = new DOMParser().parseFromString(
      decodeURIComponent(src.slice(src.indexOf(',') + 1)),
      'image/svg+xml',
    );
    expect(parsed.querySelector('text')?.getAttribute('style')).toBe(`font-family:"Bob's Font",monospace;fill:red`);
  });

  it('reads past a `>` inside a quoted attribute of a tag that takes an entity', () => {
    const body = '<g id="a>b" style="font-family:&s;"/>';
    expect(bodyOf(declaring(`<!ENTITY s '"A"'>`, body))).toBe(`<g id="a>b" style='font-family:"A"'/>`);
  });

  it('keeps the first declaration of a name', () => {
    const subset = '<!ENTITY e "first"><!ENTITY e "second">';
    expect(bodyOf(declaring(subset, '<text>&e;</text>'))).toBe('<text>first</text>');
  });

  it.each([
    ['one that names another entity', '<!ENTITY a "x"><!ENTITY e "&a;&a;">'],
    ['one that holds markup', '<!ENTITY e "<rect/>">'],
    ['an external one', '<!ENTITY e SYSTEM "file:///etc/hosts">'],
    ['a parameter one', '<!ENTITY % e "x">'],
    ['a commented out one', '<!-- <!ENTITY e "x"> -->'],
    ['one a comment would join from two halves', '<!EN<!-- x -->TITY e "b">'],
    ['a text over the length kept', `<!ENTITY e "${'x'.repeat(1025)}">`],
  ])('does not expand %s', (_case, subset) => {
    expect(bodyOf(declaring(subset, '<text>&e;</text>'))).toBe('<text>&e;</text>');
  });

  it.each([
    ['a double-quoted value', '<!ENTITY a "<!-- x">'],
    ['a single-quoted value', "<!ENTITY a '<!-- x'>"],
    ['a processing instruction', '<?x <!-- ?>'],
    ['a SYSTEM literal', '<!ENTITY a SYSTEM "<!--">'],
    ['a PUBLIC literal', '<!ENTITY a PUBLIC "<!--" "a.svg">'],
    ['a parameter entity', '<!ENTITY % a "<!-- x">'],
  ])('reads what follows a comment opener in %s', (_case, subset) => {
    expect(bodyOf(declaring(`${subset}<!ENTITY b "2">`, '<text>&b;</text>'))).toBe('<text>2</text>');
  });

  it('writes out an entity whose text holds a comment, which the browser does not show', () => {
    const written = svgDocument(declaring('<!ENTITY t "a <!-- x --> b">', '<text>&t;</text>')) ?? '';
    const parsed = new DOMParser().parseFromString(written, 'image/svg+xml');
    expect(parsed.getElementsByTagName('parsererror')).toHaveLength(0);
    expect(parsed.getElementsByTagName('text')[0]?.textContent).toBe('a  b');
  });

  it.each([
    ['a double-quoted value', '<!ENTITY a "p<!-- Tom &amp; Ana -->q">'],
    ['a single-quoted value', "<!ENTITY a 'p<!-- Tom &amp; Ana -->q'>"],
  ])('writes out %s whose comment holds an &', (_case, subset) => {
    expect(bodyOf(declaring(subset, '<text>&a;</text>'))).toBe('<text>p<!-- Tom &amp; Ana -->q</text>');
  });

  it('writes out a single-quoted value that holds a comment', () => {
    expect(bodyOf(declaring("<!ENTITY a 'x<!-- c -->y'>", '<text>&a;</text>'))).toBe('<text>x<!-- c -->y</text>');
  });

  it.each([
    ['holds an &', '<!ENTITY a "x &amp; y">'],
    ['holds markup', '<!ENTITY a "<g/>">'],
    ['is too long', `<!ENTITY a "${'x'.repeat(1025)}">`],
    ['is external', '<!ENTITY a SYSTEM "a.ent">'],
    ['is public', '<!ENTITY a PUBLIC "-//x" "a.ent">'],
  ])('keeps a name taken when its first declaration %s', (_case, first) => {
    expect(bodyOf(declaring(`${first}<!ENTITY a "2">`, '<text>&a;</text>'))).toBe('<text>&a;</text>');
  });

  it('does not take a name for a parameter entity', () => {
    expect(bodyOf(declaring('<!ENTITY % a "x &amp; y"><!ENTITY a "2">', '<text>&a;</text>'))).toBe('<text>2</text>');
  });

  it('reads an open comment to the end once', () => {
    const from = performance.now();
    svgDocument(declaring('<!--'.repeat(50_000), '<text/>'));
    // About 1ms; over 5s when every opener is read to the end again.
    expect(performance.now() - from).toBeLessThan(2000);
  });

  it('leaves a billion laughs as written', () => {
    const laughs = [
      '<!ENTITY l0 "ha">',
      ...Array.from({ length: 9 }, (_, i) => `<!ENTITY l${i + 1} "${`&l${i};`.repeat(10)}">`),
    ];
    expect(bodyOf(declaring(laughs.join(''), '<text>&l9;</text>'))).toBe('<text>&l9;</text>');
  });

  it('stops expanding once the document has grown by a megabyte', () => {
    const text =
      svgDocument(declaring(`<!ENTITY e "${'x'.repeat(1024)}">`, `<text>${'&e;'.repeat(5000)}</text>`)) ?? '';
    expect(text.length).toBeLessThan(1_100_000);
    expect(text).toContain('&e;');
  });

  it('leaves the predefined entities and CDATA as written', () => {
    const subset = '<!ENTITY e "x">';
    expect(bodyOf(declaring(subset, '<text>&amp;<![CDATA[&e;]]><!--&e;--></text>'))).toBe(
      '<text>&amp;<![CDATA[&e;]]><!--&e;--></text>',
    );
  });
});
