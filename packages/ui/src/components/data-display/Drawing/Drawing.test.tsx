import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Drawing } from './Drawing';
import { svgDataUri, svgDocument } from './Drawing.markup';

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const SQUARE = `<svg ${NS} viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`;

/** The document the browser would decode from the `img`, parsed as strictly as it parses it. */
function drawn(testId = 'drawing'): Document {
  const src = screen.getByTestId(testId).getAttribute('src') ?? '';
  expect(src.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
  const text = decodeURIComponent(src.slice(src.indexOf(',') + 1));
  const parsed = new DOMParser().parseFromString(text, 'image/svg+xml');
  expect(parsed.getElementsByTagName('parsererror')).toHaveLength(0);
  return parsed;
}

describe('Drawing (web)', () => {
  it('is an img over a data URI at the asked size, putting nothing of the text in the page', () => {
    const { container } = render(<Drawing svg={SQUARE} width={32} height={16} dataTestId="art" />);
    const image = screen.getByTestId('art');
    expect(image.tagName).toBe('IMG');
    expect(image.style.width).toBe('2rem');
    expect(image.style.height).toBe('1rem');
    expect(container.querySelectorAll('svg, rect')).toHaveLength(0);
    expect(drawn('art').documentElement.getAttribute('viewBox')).toBe('0 0 10 10');
  });

  it('is decorative by default', () => {
    render(<Drawing svg={SQUARE} width={32} height={32} />);
    const image = screen.getByTestId('drawing');
    expect(image).toHaveAttribute('alt', '');
    expect(image).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryAllByRole('img')).toHaveLength(0);
  });

  it('is an image named by its label', () => {
    render(<Drawing svg={SQUARE} width={32} height={32} label="Scooter" />);
    const image = screen.getByRole('img', { name: 'Scooter' });
    expect(image).not.toHaveAttribute('aria-hidden');
  });

  it.each([
    ['a hex colour and a fragment reference', `<defs><path id="a" d="M0 0h1"/></defs><use href="#a" fill="#0af"/>`],
    ['percentages', '<rect width="100%" height="50%"/>'],
    ['both kinds of quote', `<text font-family="'Nunito Sans'" aria-label='say "hi"'>'"</text>`],
    ['non-ASCII letters', '<text>Ação não é só ünï 🛵</text>'],
    ['line breaks and tabs', '<text\n\tx="1">one\r\ntwo\nthree</text>'],
    ['escaped entities', '<text>a &amp; b &lt;c&gt;</text>'],
  ])('keeps %s', (_case, body) => {
    const text = `<svg ${NS} viewBox="0 0 10 10">${body}</svg>`;
    render(<Drawing svg={text} width={10} height={10} />);
    const expected = new DOMParser().parseFromString(svgDocument(text) ?? '', 'image/svg+xml');
    expect(drawn().documentElement.outerHTML).toBe(expected.documentElement.outerHTML);
    expect(screen.getByTestId('drawing').getAttribute('src')).not.toMatch(/[#"<>\n\r\t ]/);
  });

  it('draws half a surrogate pair as the replacement character instead of throwing', () => {
    render(<Drawing svg={`<svg ${NS}><text>a\uD83Db\uDEF5c 🛵</text></svg>`} width={10} height={10} />);
    expect(drawn().documentElement.textContent).toBe('a\uFFFDb\uFFFDc 🛵');
  });

  it('adds the xmlns an img needs when the text has none', () => {
    render(<Drawing svg='<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>' width={10} height={10} />);
    expect(drawn().documentElement.namespaceURI).toBe('http://www.w3.org/2000/svg');
  });

  it.each([
    ['empty text', ''],
    ['blank text', '  \n '],
    ['plain words', 'not a drawing'],
    ['another document', '<div><svg></svg></div>'],
    ['a document cut short', `<svg ${NS}><rect/>`],
    ['an unclosed root tag', '<svg viewBox="0 0 1 1'],
  ])('leaves an empty box of the asked size for %s', (_case, text) => {
    render(<Drawing svg={text} width={32} height={16} />);
    const box = screen.getByTestId('drawing');
    expect(box.tagName).toBe('SPAN');
    expect(box.style.width).toBe('2rem');
    expect(box.style.height).toBe('1rem');
    expect(box).toHaveAttribute('aria-hidden', 'true');
  });

  it('keeps the name on the empty box', () => {
    render(<Drawing svg="" width={32} height={16} label="Scooter" />);
    expect(screen.getByRole('img', { name: 'Scooter' }).tagName).toBe('SPAN');
  });

  it('empties the box when the browser refuses the document, and tries the next one', () => {
    const bad = `<svg ${NS}><g></svg>`;
    const { rerender } = render(<Drawing svg={bad} width={32} height={32} />);
    fireEvent.error(screen.getByTestId('drawing'));
    expect(screen.getByTestId('drawing').tagName).toBe('SPAN');
    rerender(<Drawing svg={SQUARE} width={32} height={32} />);
    expect(screen.getByTestId('drawing').tagName).toBe('IMG');
  });
});

describe('svgDocument', () => {
  it('drops the prolog and the trailing comments', () => {
    const text =
      '\uFEFF<?xml version="1.0"?>\n<!-- a --><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x.dtd">\n<svg></svg>\n<!-- b -->';
    expect(svgDocument(text)).toBe('<svg xmlns="http://www.w3.org/2000/svg" color="black"></svg>');
  });

  it('completes a self-closing root, and an xlink reference with its namespace', () => {
    expect(svgDocument('<svg/>')).toBe('<svg xmlns="http://www.w3.org/2000/svg" color="black"/>');
    expect(svgDocument('<svg><use xlink:href="#a"/></svg>')).toContain('xmlns:xlink="http://www.w3.org/1999/xlink"');
  });

  it('adds nothing the root already has', () => {
    const text = `<svg ${NS} xmlns:xlink="http://www.w3.org/1999/xlink" color="red" data-x=">"><use xlink:href="#a"/></svg>`;
    expect(svgDocument(text)).toBe(text);
  });

  it('keeps a root colour set in style, and is not fooled by stop-color', () => {
    expect(svgDocument('<svg style="color: red"></svg>')).not.toContain('color="black"');
    expect(svgDocument('<svg stop-color="red"></svg>')).toContain('color="black"');
  });

  it('gives up fast on a long run of comments with no drawing after them', () => {
    expect(svgDocument('<!-- a -->'.repeat(5000))).toBeNull();
  });

  it('encodes what a URL would swallow', () => {
    expect(svgDataUri('<svg>#%"\n</svg>')).toBe('data:image/svg+xml;charset=utf-8,%3Csvg%3E%23%25%22%0A%3C%2Fsvg%3E');
  });
});
