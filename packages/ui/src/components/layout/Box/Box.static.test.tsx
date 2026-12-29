import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './index';

describe('Box position static (web)', () => {
  it('says so, for a box that sticks only at times', () => {
    const { rerender } = render(<Box dataTestId="actions" position="sticky" bottom="px(-1)" />);
    expect(window.getComputedStyle(screen.getByTestId('actions')).position).toBe('sticky');
    rerender(<Box dataTestId="actions" position="static" bottom="px(-1)" />);
    expect(window.getComputedStyle(screen.getByTestId('actions')).position).toBe('static');
  });
});
