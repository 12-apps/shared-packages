import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ToastCard } from './ToastCard';
import { densityThemeOptions } from '../../../tokens/density';
import type { DensityLevel } from '../../../tokens/density.core';

const drawAt = (density: DensityLevel) =>
  render(
    <ThemeProvider theme={createTheme(densityThemeOptions(density))}>
      <ToastCard
        message="Order saved"
        severity="success"
        actions={[{ label: 'Undo' }]}
        dismissible
        dismissLabel="Close"
        onAction={vi.fn()}
        onClose={vi.fn()}
      />
    </ThemeProvider>,
  );

describe('ToastCard at a host density', () => {
  // The sizes around them scale; what a finger has to hit does not (FUT-7304).
  it.each<DensityLevel>(['compact', 'normal', 'comfortable'])('keeps its buttons 40 real px at %s', (density) => {
    drawAt(density);

    const close = getComputedStyle(screen.getByTestId('toast-close'));
    expect(getComputedStyle(screen.getByTestId('toast-action')).minHeight).toBe('40px');
    expect(close.minHeight).toBe('40px');
    expect(close.minWidth).toBe('40px');
  });

  it.each([
    ['compact', '0.675rem'],
    ['normal', '0.75rem'],
  ] as const)('scales the rest of the card with the type at %s', (density, radius) => {
    drawAt(density);

    expect(getComputedStyle(screen.getByTestId('toast')).borderRadius).toBe(radius);
  });
});
