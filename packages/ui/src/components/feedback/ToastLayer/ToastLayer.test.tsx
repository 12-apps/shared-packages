import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ToastCard, ToastSurface } from './ToastCard';
import { ToastFrame } from './ToastLayer';
import { densityThemeOptions } from '../../../tokens/density';
import type { DensityLevel } from '../../../tokens/density.core';
import { Text } from '../../typography/Text/Text';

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

describe('ToastFrame', () => {
  it.each([
    ['the pointer is over', 'mouseEnter', 'mouseLeave'],
    ['the focus is on', 'focus', 'blur'],
  ] as const)('pauses while %s the toast, and resumes when it leaves', (_, enter, leave) => {
    const onPause = vi.fn();
    const onResume = vi.fn();
    render(<ToastFrame role="status" onPause={onPause} onResume={onResume}>Order saved</ToastFrame>);

    fireEvent[enter](screen.getByRole('status'));
    expect([onPause.mock.calls.length, onResume.mock.calls.length]).toEqual([1, 0]);
    fireEvent[leave](screen.getByRole('status'));
    expect([onPause.mock.calls.length, onResume.mock.calls.length]).toEqual([1, 1]);
  });
});

describe('the inverse surface', () => {
  it.each(['light', 'dark'] as const)('writes a text inside it in the ink of the card on a %s screen', (mode) => {
    render(
      <ThemeProvider theme={createTheme({ palette: { mode } })}>
        <ToastSurface testId="surface"><Text variant="body">Receipt</Text></ToastSurface>
        <Text variant="body">Page</Text>
      </ThemeProvider>,
    );

    const ink = getComputedStyle(screen.getByText('Receipt')).color;
    expect(ink).toBe(getComputedStyle(screen.getByTestId('surface')).color);
    expect(ink).not.toBe(getComputedStyle(screen.getByText('Page')).color);
  });
});
