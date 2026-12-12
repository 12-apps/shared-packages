/**
 * `groupSize` ON THE WEB (FUT-6875): the device install code, 8 boxes drawn
 * as two groups of 4 ("XXXX XXXX"). The separator is only drawn: the slots,
 * their test IDs, typing and paste run across it as one field. Left out, the
 * row is exactly what every caller drew before.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { must } from '../../../../test-utils/must';
import { InputOTP } from '../InputOTP';
import { groupSizeOf, separatorCount, startsGroup } from '../InputOTP.core';

const slot = (index: number): HTMLInputElement => screen.getByTestId(`code-slot-${index}`) as HTMLInputElement;
const separators = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('[data-otp-separator]'));

/** A controlled field, the way every caller drives it. */
function Controlled(props: { groupSize?: number; onComplete?: (code: string) => void }): React.JSX.Element {
  const [value, setValue] = React.useState('');
  return <InputOTP dataTestId="code" length={8} value={value} onChange={setValue} {...props} />;
}

describe('InputOTP groupSize (web)', () => {
  it('draws 8 boxes as two groups of 4, with one hidden separator between box 4 and box 5', () => {
    render(<InputOTP dataTestId="code" length={8} groupSize={4} aria-label="Código da instalação" />);

    expect(screen.getAllByRole('textbox')).toHaveLength(8);
    expect(separators()).toHaveLength(1);
    const separator = screen.getByTestId('code-separator-4');
    expect(separator).toHaveAttribute('aria-hidden', 'true');
    // Between the 4th and the 5th field, in the DOM order the row lays out.
    const field = (index: number): Element => must(slot(index).closest('.MuiTextField-root'));
    expect(field(3).nextElementSibling).toBe(separator);
    expect(separator.nextElementSibling).toBe(field(4));
    // The prototype's 12px spacer, in rem like every length the web writes.
    expect(separator).toHaveStyle({ width: '0.75rem', flexShrink: '0' });
    // The group is still one code, named once.
    expect(screen.getByRole('group', { name: 'Código da instalação' })).toBe(screen.getByTestId('code'));
  });

  it('draws no separator when the option is left out', () => {
    render(<InputOTP dataTestId="code" length={8} />);

    expect(separators()).toHaveLength(0);
    expect(screen.getAllByRole('textbox')).toHaveLength(8);
  });

  it.each([0, -4, 2.5, 8, 12])('ignores a groupSize of %s: one row, as before', (groupSize) => {
    render(<InputOTP dataTestId="code" length={8} groupSize={groupSize} />);

    expect(separators()).toHaveLength(0);
  });

  it('splits an uneven code into full groups and a shorter last one', () => {
    render(<InputOTP dataTestId="code" length={6} groupSize={4} />);

    expect(separators()).toHaveLength(1);
    expect(screen.getByTestId('code-separator-4')).toBeInTheDocument();
  });

  it('draws the narrow 6px separator under fit="width", leaving the rest to the slots', () => {
    render(<InputOTP dataTestId="code" length={8} groupSize={4} fit="width" />);

    expect(screen.getByTestId('code-separator-4')).toHaveStyle({ width: '0.375rem', flexShrink: '0' });
    expect(must(slot(0).closest('.MuiTextField-root'))).toHaveStyle({ flexGrow: '1' });
  });

  it('types across the separator from box 4 to box 5 and reports the whole code', async () => {
    const onComplete = vi.fn();
    render(<Controlled groupSize={4} onComplete={onComplete} />);

    '4821'.split('').forEach((digit, index) => fireEvent.change(slot(index), { target: { value: digit } }));
    await waitFor(() => expect(slot(4)).toHaveFocus());
    '7305'.split('').forEach((digit, index) => fireEvent.change(slot(index + 4), { target: { value: digit } }));
    expect(onComplete).toHaveBeenCalledWith('48217305');
  });

  it('spreads a pasted code over both groups', () => {
    const onComplete = vi.fn();
    render(<Controlled groupSize={4} onComplete={onComplete} />);

    fireEvent.paste(slot(0), { clipboardData: { getData: () => '48217305' } });
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((index) => slot(index).value).join('')).toBe('48217305');
    expect(onComplete).toHaveBeenCalledWith('48217305');
  });

  it('steps back across the separator on Backspace in an empty box 5', async () => {
    render(<Controlled groupSize={4} />);

    '4821'.split('').forEach((digit, index) => fireEvent.change(slot(index), { target: { value: digit } }));
    await waitFor(() => expect(slot(4)).toHaveFocus());
    fireEvent.keyDown(slot(4), { key: 'Backspace' });
    await waitFor(() => expect(slot(3)).toHaveFocus());
  });
});

describe('InputOTP group arithmetic', () => {
  it('takes only a whole group size from 1 to under the length', () => {
    expect(groupSizeOf(8, 4)).toBe(4);
    expect(groupSizeOf(8, 1)).toBe(1);
    expect(groupSizeOf(8, undefined)).toBeNull();
    expect(groupSizeOf(8, 8)).toBeNull();
    expect(groupSizeOf(8, 0)).toBeNull();
    expect(groupSizeOf(8, 2.5)).toBeNull();
    expect(groupSizeOf(8, Number.NaN)).toBeNull();
  });

  it('counts the separators and places them at each group start', () => {
    expect(separatorCount(8, 4)).toBe(1);
    expect(separatorCount(6, 4)).toBe(1);
    expect(separatorCount(9, 3)).toBe(2);
    expect(separatorCount(8, undefined)).toBe(0);
    expect([0, 1, 2, 3, 4, 5, 6, 7].filter((index) => startsGroup(index, 8, 4))).toEqual([4]);
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].filter((index) => startsGroup(index, 9, 3))).toEqual([3, 6]);
  });
});
