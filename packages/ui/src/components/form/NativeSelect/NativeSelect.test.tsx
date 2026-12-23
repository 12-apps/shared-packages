import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NativeSelect } from './index';

const OPTIONS = [
  { value: '', label: 'All stores' },
  { value: 'centro', label: 'Centro' },
  { value: 'closed', label: 'Harbour', disabled: true },
];

describe('NativeSelect (web)', () => {
  it('is a real select, with its name and its test id on it', () => {
    render(<NativeSelect aria-label="Store" options={OPTIONS} value="centro" onChange={vi.fn()} dataTestId="store" />);
    const select = screen.getByRole('combobox', { name: 'Store' });
    expect(select.tagName).toBe('SELECT');
    expect(select).toBe(screen.getByTestId('store'));
    expect(select).toHaveValue('centro');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['All stores', 'Centro', 'Harbour']);
    expect(screen.getByRole('option', { name: 'Harbour' })).toBeDisabled();
  });

  it('hands out the value, an empty one too', () => {
    const onChange = vi.fn();
    render(<NativeSelect aria-label="Store" options={OPTIONS} value="centro" onChange={onChange} />);
    fireEvent.change(screen.getByTestId('native-select'), { target: { value: '' } });
    expect(onChange.mock.calls).toEqual([['']]);
  });

  it('ends a long value in an ellipsis, in a field a finger can hit', () => {
    render(<NativeSelect aria-label="Store" size="sm" options={OPTIONS} value="" onChange={vi.fn()} />);
    expect(screen.getByTestId('native-select')).toHaveStyle({
      minHeight: '2.5rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
    });
  });

  it('fills its parent unless told, and is never wider than it', () => {
    const { rerender } = render(<NativeSelect aria-label="Store" options={OPTIONS} value="" onChange={vi.fn()} />);
    const field = screen.getByTestId('native-select').parentElement;
    expect(field).toHaveStyle({ width: '100%' });
    rerender(<NativeSelect aria-label="Store" options={OPTIONS} value="" onChange={vi.fn()} fullWidth={false} />);
    expect(field).not.toHaveStyle({ width: '100%' });
    expect(field).toHaveStyle({ maxWidth: '100%' });
  });

  it('is disabled when told', () => {
    render(<NativeSelect aria-label="Store" options={OPTIONS} value="" onChange={vi.fn()} disabled />);
    expect(screen.getByRole('combobox')).toBeDisabled();
  });
});
