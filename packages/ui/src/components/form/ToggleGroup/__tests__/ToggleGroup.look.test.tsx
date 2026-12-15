import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ToggleGroup } from '../ToggleGroup';
import type { ToggleGroupProps } from '../ToggleGroup.types';
import { fieldDisabledOf, fieldLineOf, mixOpaque } from '../ToggleGroup.tones';
import { decomposeColor, getContrastRatio } from '../../../../tokens/color';

const theme = createTheme();
const options = [
  { value: 'unit', label: 'Por unidade' },
  { value: 'kg', label: 'Por kg', ariaLabel: 'Vende por quilo' },
];

function draw(props: Partial<Omit<ToggleGroupProps, 'ref'>> = {}) {
  return render(
    <ThemeProvider theme={theme}>
      <ToggleGroup variant="exclusive" options={options} value="kg" dataTestId="sells-by" {...props} />
    </ThemeProvider>,
  );
}

describe('ToggleGroup look (segmented, fit)', () => {
  it('draws the segmented field look: one hairline frame, the chosen part filled, the parts as wide as asked', () => {
    draw({ look: 'segmented', tone: 'field', fullWidth: false, partMinWidth: 120, partMinHeight: 48 });
    const group = screen.getByTestId('sells-by');
    expect(group).toHaveAttribute('data-look', 'segmented');
    const frame = getComputedStyle(group);
    expect(frame.display).toBe('flex');
    expect(frame.width).toBe('auto');
    expect(frame.borderTopColor).toBe(fieldLineOf(theme.palette));
    const unit = getComputedStyle(screen.getByTestId('sells-by-item-unit'));
    expect(unit.minWidth).toBe(theme.typography.pxToRem(120));
    expect(getComputedStyle(screen.getByTestId('sells-by-item-kg')).backgroundColor).toBe('rgb(25, 118, 210)');
  });

  it('spans the row by default and keeps the caller sx after the look', () => {
    draw({ look: 'segmented', sx: { width: '50%' } });
    expect(getComputedStyle(screen.getByTestId('sells-by')).width).toBe('50%');
  });

  it('names a part by its ariaLabel, and leaves the grouped look as it was', () => {
    draw();
    expect(screen.getByTestId('sells-by')).not.toHaveAttribute('data-look');
    expect(screen.getByTestId('sells-by-item-kg')).toHaveAttribute('aria-label', 'Vende por quilo');
  });

  it('ignores a tap while busy and says so', () => {
    const onChange = vi.fn();
    draw({ look: 'fit', busy: true, onChange });
    expect(screen.getByTestId('sells-by')).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(screen.getByTestId('sells-by-item-unit'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps an aria-busy the caller set on the group when busy is unset (FUT-6981)', () => {
    const onChange = vi.fn();
    const { rerender } = draw({ 'aria-busy': true, onChange });
    expect(screen.getByTestId('sells-by')).toHaveAttribute('aria-busy', 'true');
    rerender(
      <ThemeProvider theme={theme}>
        <ToggleGroup variant="exclusive" options={options} value="kg" dataTestId="sells-by" onChange={onChange} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('sells-by')).not.toHaveAttribute('aria-busy');
    fireEvent.click(screen.getByTestId('sells-by-item-unit'));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('greys a disabled field-tone group, its ink at 4.5:1 or better, with no brand fill (sp#1277 B1)', () => {
    draw({ look: 'segmented', tone: 'field', disabled: true });
    const greyed = fieldDisabledOf(theme.palette);
    const unit = getComputedStyle(screen.getByTestId('sells-by-item-unit'));
    expect(unit.backgroundColor).toBe(greyed.ground);
    expect(unit.color).toBe(greyed.ink);
    const kg = getComputedStyle(screen.getByTestId('sells-by-item-kg'));
    expect(kg.backgroundColor).toBe(greyed.chosenGround);
    expect(kg.color).toBe(greyed.chosenInk);
    for (const mode of ['light', 'dark'] as const) {
      const pair = fieldDisabledOf(createTheme({ palette: { mode } }).palette);
      expect(getContrastRatio(pair.ink, pair.ground)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(pair.chosenInk, pair.chosenGround)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('draws the field line translucent on MUI\'s translucent palette, unchanged on an opaque one (FUT-6981)', () => {
    for (const palette of [theme.palette, createTheme({ palette: { mode: 'dark' } }).palette]) {
      const line = fieldLineOf(palette);
      const alphaOf = (color: string): number => decomposeColor(color).values[3] ?? 1;
      expect(line).not.toMatch(/^rgb\((0, 0, 0|255, 255, 255)\)$/);
      expect(alphaOf(line)).toBeGreaterThan(alphaOf(palette.divider));
      expect(alphaOf(line)).toBeLessThan(alphaOf(palette.text.disabled));
    }
    const opaque = { mode: 'light' as const, divider: '#C4CCC2', text: { primary: '#111827', disabled: '#9CA3AF' }, background: { paper: '#fff' } };
    expect(fieldLineOf(opaque)).toBe(mixOpaque(opaque.divider, opaque.text.disabled, 0.37));
  });
});
