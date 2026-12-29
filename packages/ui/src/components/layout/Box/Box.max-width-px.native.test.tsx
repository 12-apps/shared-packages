import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';

describe('Box maxWidth in px(N) (native)', () => {
  it('draws the same number as dp', () => {
    render(<Box maxWidth="px(420)" dataTestId="box" />);
    expect(window.getComputedStyle(screen.getByTestId('box')).maxWidth).toBe('420px');
  });
});
