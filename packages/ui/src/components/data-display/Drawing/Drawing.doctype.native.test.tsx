import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Drawing } from './Drawing.native';

describe('Drawing (native) with entities its DOCTYPE declares', () => {
  it('draws the document with the entities written out', () => {
    const svg = `<!DOCTYPE svg [<!ENTITY ns "http://www.w3.org/2000/svg"><!ENTITY ink "#0af">]>
<svg xmlns="&ns;" viewBox="0 0 10 10"><rect width="10" height="10" fill="&ink;"/></svg>`;
    render(<Drawing svg={svg} width={32} height={32} />);
    expect(screen.getByTestId('drawing').querySelector('rect')).toHaveAttribute('fill', '#0af');
  });

  it('draws an entity whose text holds a comment, without the comment', () => {
    const svg = `<!DOCTYPE svg [<!ENTITY t "a <!-- x --> b">]><svg viewBox="0 0 50 50"><text y="20">&t;</text></svg>`;
    render(<Drawing svg={svg} width={32} height={32} />);
    expect(screen.getByTestId('drawing').querySelector('text')?.textContent).toBe('a  b');
  });

  it.each([
    ['in a style', `"font-family:'Arial';font-size:12;"`, '<text style="&e;" y="20">Oi</text>', 'Oi'],
    ['in text', `'say "hi"'`, '<text y="20">&e;</text>', 'say "hi"'],
    ['in an attribute', `"'Arial'"`, '<text font-family="&e;" y="20">Oi</text>', 'Oi'],
  ])('draws an entity that holds a quote %s', (_case, value, body, drawn) => {
    const svg = `<!DOCTYPE svg [<!ENTITY e ${value}>]><svg viewBox="0 0 50 50">${body}</svg>`;
    render(<Drawing svg={svg} width={32} height={32} />);
    expect(screen.getByTestId('drawing').querySelector('text')?.textContent).toBe(drawn);
  });
});
