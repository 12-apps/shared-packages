import { describe, expect, it } from 'vitest';

import { svgDocument } from './Drawing.markup';

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const BODY = '<rect width="1" height="1"/>';
const SVG = `<svg ${NS} color="red">${BODY}</svg>`;

/** The edges of what counts as a whole document. */
describe('svgDocument at its edges', () => {
  it.each([
    ['a newline after the root', `${SVG}\n`, SVG],
    ['a space before the closing bracket', SVG.replace('</svg>', '</svg >'), SVG.replace('</svg>', '</svg >')],
    [
      'a `>` in a root attribute, with another attribute after it',
      `<svg ${NS} aria-label="a>b" color="red"/>`,
      `<svg ${NS} aria-label="a>b" color="red"/>`,
    ],
    ['a DOCTYPE with an internal subset', `<!DOCTYPE svg [<!ELEMENT svg ANY>]>${SVG}`, SVG],
    ['a DOCTYPE written in lower case', `<!doctype svg>${SVG}`, SVG],
  ])('reads %s', (_case, text, expected) => {
    expect(svgDocument(text)).toBe(expected);
  });

  it.each([
    ['another element whose name starts with svg', `<svgfoo ${NS}></svg>`],
    ['text after a self-closed root', `<svg ${NS}/> and more`],
  ])('refuses %s', (_case, text) => {
    expect(svgDocument(text)).toBeNull();
  });
});

describe('the viewBox an absolute size implies', () => {
  it.each([
    ['24PX', '4Pt', '0 0 24 5.333333333333333'],
    ['101.6q', '2pc', '0 0 96 32'],
  ])('reads %s by %s', (width, height, viewBox) => {
    expect(svgDocument(`<svg width="${width}" height="${height}"></svg>`)).toContain(` viewBox="${viewBox}"`);
  });
});
