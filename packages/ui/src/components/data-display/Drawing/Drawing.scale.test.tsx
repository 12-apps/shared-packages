import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Drawing } from './Drawing';
import { svgDocument } from './Drawing.markup';

const sized = (attributes: string) => `<svg ${attributes}><rect x="10" y="10" width="30" height="20"/></svg>`;
const viewBox = (attributes: string) => /viewBox="([^"]*)"/.exec(svgDocument(sized(attributes)) ?? '')?.[1];

describe('Drawing (web) with a root sized by width and height alone', () => {
  it('hands the browser the viewBox the two imply', () => {
    render(<Drawing svg={sized('width="50" height="40"')} width={200} height={120} />);
    const src = decodeURIComponent(screen.getByTestId('drawing').getAttribute('src') ?? '');
    expect(src).toContain('viewBox="0 0 50 40"');
  });

  it.each([
    ['px', 'width="50px" height="40px"', '0 0 50 40'],
    ['absolute units', `height='1in' width='12pt'`, '0 0 16 96'],
    ['decimals', 'width="10.5" height=".5"', '0 0 10.5 0.5'],
    ['an exponent and a plus sign', 'width="5e1" height="+4E+1px"', '0 0 50 40'],
  ])('reads %s', (_case, attributes, expected) => {
    expect(viewBox(attributes)).toBe(expected);
  });

  it('keeps the viewBox the root has', () => {
    expect(viewBox('width="50" height="40" viewBox="0 0 5 4"')).toBe('0 0 5 4');
  });

  it.each([
    ['one side only', 'width="50"'],
    ['a percentage', 'width="100%" height="40"'],
    ['a font unit', 'width="2em" height="2em"'],
    ['a zero', 'width="0" height="40"'],
    ['a number past what a double holds', 'width="1e999" height="40"'],
    ['the size of something else', 'data-width="5" stroke-width="5" height="40"'],
    ['the size inside another value', `aria-label='width="5"' height="40"`],
  ])('adds none for %s', (_case, attributes) => {
    expect(viewBox(attributes)).toBeUndefined();
  });
});
