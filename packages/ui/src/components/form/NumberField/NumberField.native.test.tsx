import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { NumberField } from './NumberField.native';
import { createUiTheme } from '../../../tokens/theme';

function Controlled({ initial = null, onChange, ...rest }: { initial?: number | null; onChange?: (v: number | null) => void; min?: number; max?: number; step?: number; hint?: string; flush?: boolean; suffix?: React.ReactNode }) {
  const [value, setValue] = React.useState<number | null>(initial);
  return (
    <NumberField
      dataTestId="minutes"
      aria-label="Minutos"
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
      {...rest}
    />
  );
}

describe('NumberField (native)', () => {
  it('keeps only the digits of a change and reports a number, null once cleared', () => {
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    const field = screen.getByTestId('minutes') as HTMLInputElement;
    fireEvent.change(field, { target: { value: '1.500 min' } });
    expect(onChange).toHaveBeenLastCalledWith(1500);
    expect(field.value).toBe('1500');
    fireEvent.change(field, { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(field.value).toBe('');
  });

  it('opens the number pad', () => {
    render(<Controlled />);
    expect(screen.getByTestId('minutes')).toHaveAttribute('inputmode', 'numeric');
  });

  it('steps with the arrow keys inside its bounds, and the blur brings a typed value back inside', () => {
    const onChange = vi.fn();
    render(<Controlled initial={9} max={10} min={2} onChange={onChange} />);
    const field = screen.getByTestId('minutes');
    fireEvent.keyDown(field, { key: 'ArrowUp' });
    expect(onChange).toHaveBeenLastCalledWith(10);
    fireEvent.keyDown(field, { key: 'ArrowUp' });
    expect(onChange).toHaveBeenCalledTimes(1);
    fireEvent.change(field, { target: { value: '1' } });
    fireEvent.blur(field);
    expect(onChange).toHaveBeenLastCalledWith(2);
  });

  it('draws the suffix in the end slot and takes no side padding when flush', () => {
    render(<Controlled initial={5} suffix="min" flush />);
    expect(screen.getByText('min')).toBeTruthy();
    expect(screen.getByTestId('minutes')).toHaveStyle({ paddingLeft: '0px', paddingRight: '0px' });
  });

  it('puts a word or a number before the digits in a Text, never bare in a View (sp#1277 B2)', () => {
    const ink = createUiTheme().palette.text.secondary;
    const { rerender } = render(<NumberField aria-label="Code" value={12} onChange={() => {}} startAdornment="Code" flush />);
    expect(screen.getByText('Code')).toHaveStyle({ color: ink });
    rerender(<NumberField aria-label="Code" value={12} onChange={() => {}} startAdornment={7} />);
    expect(screen.getByText('7')).toHaveStyle({ color: ink });
  });
});
