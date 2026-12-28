import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { DayBoundInput, readEdit, type DayBoundInputProps } from './data-views-day-input.native';

/** THE NATIVE DAY FIELD: the web field's rules, on the react-native-web render. */
const MASK = 'dd/mm/aaaa';

function Field({ heard, ...props }: Partial<DayBoundInputProps> & { heard?: (bound: string | undefined) => void }) {
  const [value, setValue] = React.useState<string | undefined>(props.value);
  return (
    <DayBoundInput
      label="Início"
      mask={MASK}
      testId="day"
      {...props}
      value={value}
      onChange={(bound) => {
        heard?.(bound);
        setValue(bound);
      }}
    />
  );
}

const field = (): HTMLInputElement => screen.getByTestId<HTMLInputElement>('day');
const setText = (value: string): void => {
  fireEvent.change(field(), { target: { value } });
};

describe('DayBoundInput (native)', () => {
  it('shows the applied day in the mask, under its label, with the mask as placeholder', () => {
    render(<Field value="2026-08-05" />);
    expect(screen.getByLabelText('Início')).toBe(field());
    expect(field()).toHaveValue('05/08/2026');
    expect(field()).toHaveAttribute('placeholder', MASK);
    expect(field()).toHaveAttribute('inputmode', 'numeric');
  });

  it('masks what is typed, and applies only a whole day', () => {
    const heard = vi.fn();
    render(<Field heard={heard} />);
    setText('0508');
    expect(field()).toHaveValue('05/08');
    expect(heard).not.toHaveBeenCalled();
    setText('05/082026');
    expect(field()).toHaveValue('05/08/2026');
    expect(heard).toHaveBeenLastCalledWith('2026-08-05');
  });

  it('opens the bound when it is emptied', () => {
    const heard = vi.fn();
    render(<Field value="2026-08-05" heard={heard} />);
    setText('');
    expect(heard).toHaveBeenLastCalledWith(undefined);
  });

  it('reads an ISO day put into a field that already holds one as THAT day', () => {
    render(<Field value="2026-08-05" />);
    setText('05/08/20262026-10-01');
    expect(field()).toHaveValue('01/10/2026');
  });

  it('takes no eleventh character', () => {
    const heard = vi.fn();
    render(<Field value="2026-08-05" heard={heard} />);
    setText('05/108/2026');
    expect(field()).toHaveValue('05/08/2026');
    expect(heard).not.toHaveBeenCalled();
  });

  it('marks a day that does not exist, says so, and keeps it when left', () => {
    render(<Field value="2026-08-05" invalidMessage="Data inválida" />);
    setText('31/02/2026');
    fireEvent.blur(field());
    expect(field()).toHaveValue('31/02/2026');
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Data inválida')).toBeInTheDocument();
  });

  it('puts the applied day back over a half-typed one when it is left', () => {
    render(<Field value="2026-08-05" />);
    setText('05/0');
    fireEvent.blur(field());
    expect(field()).toHaveValue('05/08/2026');
  });

  it('points a browser at the line that judges the pair', () => {
    render(<Field error describedBy="line" />);
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(field()).toHaveAttribute('aria-describedby', 'line');
  });

  it('is shown and not editable when disabled', () => {
    render(<Field value="2026-08-05" disabled />);
    expect(field()).toHaveValue('05/08/2026');
    expect(field()).toHaveAttribute('readonly');
  });

  it('takes its own width, or the width of its box with fill', () => {
    const boxed = (): boolean =>
      [...document.querySelectorAll('*')].some((node) => getComputedStyle(node).width === '165px');
    const { rerender } = render(<Field />);
    expect(boxed()).toBe(true);
    rerender(<Field fill />);
    expect(boxed()).toBe(false);
  });
});

describe('readEdit', () => {
  it.each([
    ['typing', '05', '050', '050'],
    ['a deletion in a full field', '05/08/2026', '05/08/202', '05/08/202'],
    ['a digit over a selection of a full field', '05/08/2026', '1', '1'],
    ['a paste before the day', '05/08/2026', '2026-10-0105/08/2026', '2026-10-01'],
    ['a paste over everything', '05/08/2026', ' 2026-10-01 ', '2026-10-01'],
    ['an ISO mask, pasted after', '2026-08-05', '2026-08-052026-10-01', '2026-10-01'],
    ['an ISO mask, edited', '2026-08-05', '2026-08-0', '2026-08-0'],
  ])('%s', (_case, current, raw, expected) => {
    expect(readEdit(current, raw)).toBe(expected);
  });

  it('keeps an ISO-masked field that is full', () => {
    expect(readEdit('2026-08-05', '2026-08-051')).toBeNull();
  });
});
