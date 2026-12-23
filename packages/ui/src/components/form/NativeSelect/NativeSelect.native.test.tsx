import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NativeSelect } from './index.native';

const OPTIONS = [
  { value: '', label: 'All stores' },
  { value: 'centro', label: 'Centro' },
];

describe('NativeSelect (native)', () => {
  it('is the native Select: its trigger has the name and shows the chosen label', () => {
    render(<NativeSelect aria-label="Store" options={OPTIONS} value="centro" onChange={vi.fn()} dataTestId="store" />);
    const trigger = screen.getByRole('combobox', { name: /Store/ });
    expect(trigger).toBe(screen.getByTestId('store-select'));
    expect(trigger).toHaveTextContent('Centro');
  });

  it('shows the label of the option whose value is empty, and hands that value out', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <NativeSelect aria-label="Store" options={OPTIONS} value="centro" onChange={onChange} dataTestId="store" />,
    );
    fireEvent.click(screen.getByTestId('store-select'));
    fireEvent.click(screen.getByRole('option', { name: 'All stores' }));
    expect(onChange.mock.calls).toEqual([['']]);
    rerender(<NativeSelect aria-label="Store" options={OPTIONS} value="" onChange={onChange} dataTestId="store" />);
    expect(screen.getByTestId('store-select')).toHaveTextContent('All stores');
  });

  it('does not open while disabled', () => {
    render(<NativeSelect aria-label="Store" options={OPTIONS} value="" onChange={vi.fn()} dataTestId="store" disabled />);
    fireEvent.click(screen.getByTestId('store-select'));
    expect(screen.queryAllByRole('option')).toEqual([]);
  });

  it('stays inside its parent, and wider than its arrow, when it does not fill the line', () => {
    const long = [{ value: 'x', label: `order ${'0123456789abcdef'.repeat(8)}` }];
    render(<NativeSelect aria-label="Order" options={long} value="x" onChange={vi.fn()} dataTestId="order" fullWidth={false} />);
    expect(screen.getByTestId('order')).toHaveStyle({ minWidth: '160px', maxWidth: '100%' });
  });

  it('takes the whole line, with no width of its own, when it is full width', () => {
    render(<NativeSelect aria-label="Store" options={OPTIONS} value="centro" onChange={vi.fn()} dataTestId="store" fullWidth />);
    const field = getComputedStyle(screen.getByTestId('store'));
    expect(field.width).toBe('100%');
    expect(field.minWidth).not.toBe('160px');
    expect(field.maxWidth).not.toBe('100%');
  });
});
