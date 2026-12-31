import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { signalOnInverse, ToastCard, ToastSurface } from './ToastCard';
import * as entry from './index';
import { inverseTheme } from './toast-inverse';
import { inverseColors } from '../../../tokens/inverse';
import { ToastFrame } from './ToastLayer';
import { rgbValues } from '../../../tokens/color';
import { densityThemeOptions } from '../../../tokens/density';
import type { DensityLevel } from '../../../tokens/density.core';
import { exactRatio } from '../../form/Button/Button.hover';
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

describe('what a host can reach', () => {
  it.each(['TOAST_VIEWPORT_SX', 'inverseColors', 'inverseTheme', 'toastSurfaceSx'])('hands out no %s', (handle) => {
    expect(Object.keys(entry)).not.toContain(handle);
  });

  it('takes no style on a surface', () => {
    render(
      <>
        <ToastSurface testId="plain">Receipt</ToastSurface>
        {/* @ts-expect-error a surface has no `sx` */}
        <ToastSurface testId="styled" sx={{ alignSelf: 'flex-start', padding: '7px' }}>Receipt</ToastSurface>
      </>,
    );

    expect(screen.getByTestId('styled').className).toBe(screen.getByTestId('plain').className);
  });
});

describe('where a surface stands in its column', () => {
  it.each([
    ['start', 'flex-start'],
    ['center', 'center'],
    ['end', 'flex-end'],
    ['stretch', 'stretch'],
    ['baseline', 'baseline'],
  ] as const)('puts one that asks for %s at %s', (alignSelf, drawn) => {
    render(<ToastSurface testId="surface" alignSelf={alignSelf}>Receipt</ToastSurface>);

    expect(getComputedStyle(screen.getByTestId('surface')).alignSelf).toBe(drawn);
  });

  it('writes nothing for one that asks for no place', () => {
    render(<ToastSurface testId="surface">Receipt</ToastSurface>);

    expect(getComputedStyle(screen.getByTestId('surface')).alignSelf).toBe('');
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

  it.each(['light', 'dark'] as const)('marks every kind at 3:1 or more on the card of a %s screen', (mode) => {
    const turned = inverseTheme(createTheme({ palette: { mode } }));
    const ground = rgbValues(turned.palette.background.paper);
    (['success', 'info', 'warning', 'error'] as const).forEach((kind) => {
      expect(exactRatio(rgbValues(signalOnInverse(turned, kind)), ground), kind).toBeGreaterThanOrEqual(3);
    });
  });

  // Bare elements: jsdom applies the last rule and not the most specific one, so `Button`'s own would hide
  // the card's. The story `AButtonIsEdgedAndRingedInTheInk` holds both on a real Button, in a browser.
  it.each(['light', 'dark'] as const)('edges a button in the ink of the card, and rings the focused one, on a %s screen', (mode) => {
    const theme = createTheme({ palette: { mode } });
    render(
      <ThemeProvider theme={theme}>
        <ToastSurface>
          <button type="button" className="MuiButton-root">Print</button>
          <button type="button" className="MuiButton-root Mui-focusVisible">Undo</button>
          <button type="button" className="MuiButton-root Mui-disabled">Sent</button>
        </ToastSurface>
      </ThemeProvider>,
    );
    const resting = getComputedStyle(screen.getByRole('button', { name: 'Print' }));
    const focused = getComputedStyle(screen.getByRole('button', { name: 'Undo' }));
    const { ink } = inverseColors(theme);

    expect(rgbValues(resting.borderTopColor)).toEqual([...rgbValues(ink).slice(0, 3), 0.48]);
    const disabled = getComputedStyle(screen.getByRole('button', { name: 'Sent' }));
    expect(rgbValues(disabled.borderTopColor)).toEqual([...rgbValues(ink).slice(0, 3), 0.2]);
    expect(resting.outline).toBe('');
    expect([focused.outline, focused.outlineOffset]).toEqual([`0.125rem solid ${ink}`, '0.125rem']);
  });
});
