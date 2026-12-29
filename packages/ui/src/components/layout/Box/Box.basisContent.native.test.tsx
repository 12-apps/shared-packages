import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';

/** `basis="min-content"` on native (FUT-9412): Yoga has no such basis, so the box starts at 0 and grows. */
const basisOf = (id: string): string => screen.getByTestId(id).style.flexBasis;

describe('Box basis="min-content" (native)', () => {
  it('starts at 0, and keeps the grow and shrink beside it', () => {
    render(<Box grow={1} shrink={1} basis="min-content" minWidth={0} dataTestId="name" />);
    expect(basisOf('name')).toMatch(/^0(px|%)?$/u);
    expect(screen.getByTestId('name')).toHaveStyle({ flexGrow: '1', flexShrink: '1' });
  });

  it('leaves the other bases as they are written', () => {
    render(<><Box basis="auto" dataTestId="auto" /><Box basis="50%" dataTestId="half" /><Box basis={24} dataTestId="px" /></>);
    expect(['auto', 'half', 'px'].map(basisOf)).toEqual(['auto', '50%', '24px']);
  });
});
