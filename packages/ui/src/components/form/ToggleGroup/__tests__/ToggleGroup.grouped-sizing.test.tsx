/**
 * The grouped look's sizing (FUT-7083): a group height, a part's least height
 * and side padding, its label size and weight, in place of the size's field
 * height and its 500 weight. The native half is `ToggleGroup.grouped-sizing.native.test.tsx`.
 */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { ToggleGroup } from '../ToggleGroup';
import type { ToggleGroupProps } from '../ToggleGroup.types';

const theme = createTheme();
const options = [
  { value: 'all', label: 'Tudo' },
  { value: 'late', label: 'Atrasados' },
];

function draw(props: Partial<Omit<ToggleGroupProps, 'ref'>> = {}) {
  return render(
    <ThemeProvider theme={theme}>
      <ToggleGroup variant="exclusive" options={options} value="all" dataTestId="filter" {...props} />
    </ThemeProvider>,
  );
}

describe('ToggleGroup grouped sizing', () => {
  it('draws the group at its height and each part at the sizes asked', () => {
    draw({ groupHeight: 46, partMinHeight: 44, partPaddingX: 1.75, labelSize: 14, labelWeight: 'semibold' });
    expect(getComputedStyle(screen.getByTestId('filter')).height).toBe('2.875rem');
    const part = getComputedStyle(screen.getByTestId('filter-item-late'));
    expect([part.minHeight, part.paddingLeft, part.paddingRight, part.fontSize, part.fontWeight]).toEqual([
      '2.75rem', '14px', '14px', '0.875rem', '600',
    ]);
    expect([part.marginTop, part.marginBottom]).toEqual(['0px', '0px']);
    expect(screen.getByTestId('filter')).not.toHaveAttribute('labelWeight');
  });

  it('keeps the size\'s own field height, padding, type and 500 weight when unset', () => {
    draw({ size: 'sm' });
    const part = getComputedStyle(screen.getByTestId('filter-item-late'));
    expect([part.paddingLeft, part.fontSize, part.fontWeight]).toEqual(['0.75rem', '0.875rem', '500']);
    expect(part.minHeight).not.toBe('2.75rem');
  });

  it('leaves a segmented part\'s type to its look', () => {
    draw({ look: 'segmented', labelSize: 22, labelWeight: 'bold' });
    const part = getComputedStyle(screen.getByTestId('filter-item-late'));
    expect([part.fontSize, part.fontWeight]).not.toEqual(['1.375rem', '700']);
  });
});
