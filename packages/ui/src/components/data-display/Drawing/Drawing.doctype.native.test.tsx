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
});
