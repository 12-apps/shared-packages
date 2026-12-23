import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { RadioGroup } from './RadioGroup.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { tintOf } from '../../../tokens/declared-role';

const theme = createUiTheme();
const OPTIONS = [
  { value: 'r1', label: 'Caixa 1', description: 'sem estação' },
  { value: 'r2', label: 'Caixa 2', description: 'já é o PC-FUNDOS', disabled: true },
  { value: 'r3', label: 'Caixa 3', description: 'sem estação', dataTestId: 'register-r3' },
];

describe('RadioGroup (native)', () => {
  it('is a named radiogroup of radios, the chosen one checked, under the web test ids', () => {
    render(<RadioGroup aria-label="Em qual caixa?" value="r1" options={OPTIONS} dataTestId="registers" />);
    const group = screen.getByTestId('registers-group');
    expect(group).toHaveAttribute('role', 'radiogroup');
    expect(group).toHaveAttribute('aria-label', 'Em qual caixa?');
    expect(screen.getByTestId('registers-option-0')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('registers-option-0')).toHaveAttribute('role', 'radio');
    expect(screen.getByTestId('register-r3')).toHaveAttribute('aria-checked', 'false');
  });

  it('reports the pressed value as MUI does, and takes no press on a disabled option', () => {
    const onChange = vi.fn();
    render(<RadioGroup value="r1" options={OPTIONS} onChange={onChange} dataTestId="registers" />);
    fireEvent.click(screen.getByTestId('register-r3'));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ target: { value: 'r3' } }), 'r3');
    fireEvent.click(screen.getByTestId('registers-option-1'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('registers-option-1')).toHaveAttribute('aria-disabled', 'true');
  });

  it('draws the rows look: a bordered row, the chosen one in the brand edge and tint, a disabled one greyed', () => {
    render(<RadioGroup variant="rows" value="r1" options={OPTIONS} dataTestId="registers" />);
    const chosen = getComputedStyle(screen.getByTestId('registers-option-0'));
    expect(chosen.borderTopColor).toBe(toRgb(theme.palette.primary.main));
    expect(chosen.backgroundColor).toBe(toRgb(alpha(tintOf(theme.palette.primary), 0.08)));
    const taken = getComputedStyle(screen.getByTestId('registers-option-1'));
    expect(taken.backgroundColor).toBe(toRgb(theme.palette.action.hover));
    expect(screen.getByText('já é o PC-FUNDOS')).toBeInTheDocument();
  });

  it('shows every description until the group is laid out narrower than descriptionsFrom', () => {
    render(<RadioGroup variant="rows" descriptionsFrom={432} value="r1" options={OPTIONS} dataTestId="registers" />);
    expect(screen.getAllByText('sem estação')).toHaveLength(2);
  });

  it('lays the options in rows of `columns` equal cells, the last row padded', () => {
    const PRACAS = ['Grelha', 'Fritura', 'Saladas', 'Bebidas'].map((name) => ({ value: name, label: name }));
    render(<RadioGroup columns={3} value="Grelha" options={PRACAS} dataTestId="tv" />);
    const rows = Array.from(screen.getByTestId('tv-group').children) as HTMLElement[];
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.children.length)).toEqual([3, 3]);
    expect(getComputedStyle(rows[0] as HTMLElement).flexDirection).toBe('row');
    expect(screen.getByTestId('tv-option-3')).toHaveAttribute('role', 'radio');
  });

  it('draws a group with a long label in one column until it is measured wide enough', () => {
    const OPTIONS_LONG = [
      { value: 'grelha', label: 'Grelha' },
      { value: 'expo', label: 'Expedição “Expedição Delivery”' },
    ];
    render(<RadioGroup columns={2} value="grelha" options={OPTIONS_LONG} dataTestId="tv" />);
    const rows = Array.from(screen.getByTestId('tv-group').children);
    expect(rows.map((row) => row.children.length)).toEqual([1, 1]);
  });
});

/** react-native-web writes colours as `rgb(...)`/`rgba(...)`; jsdom reads them back the same way. */
function toRgb(colour: string): string {
  const probe = document.createElement('div');
  probe.style.color = colour;
  return probe.style.color;
}
