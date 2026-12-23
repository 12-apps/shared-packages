import { fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { BackHandler } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DateRangePicker } from './DateRangePicker.native';
import type { DateRangeDraft, DateRangePickerProps } from './DateRangePicker.types.native';
import { createUiTheme } from '../../../tokens/theme';

/** Each option the native picker hands on: to the months, to the entries and to the fields. */
const theme = createUiTheme();
const heard = vi.fn();

beforeEach(() => {
  heard.mockReset();
  vi.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove: () => undefined });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

type HostProps = Partial<Omit<DateRangePickerProps, 'value' | 'onChange'>> & { initial?: DateRangeDraft };

function Host({ initial = { from: '2027-02-10', to: null }, ...props }: HostProps): React.JSX.Element {
  const [value, setValue] = React.useState(initial);
  return (
    <DateRangePicker
      now={new Date('2027-02-10T12:00:00.000Z')}
      timeZone="UTC"
      numberOfMonths={1}
      {...props}
      value={value}
      onChange={(next) => {
        heard(next);
        setValue(next);
      }}
    />
  );
}

const month = (): HTMLElement => screen.getByTestId('calendar-month-0');
/** February 2027 opens on a Monday, so its first cell of a number from 8 up is its own. */
const day = (n: number): HTMLElement => within(month()).getByTestId(`calendar-date-${n}`);

describe('DateRangePicker (native): the months take the options', () => {
  it('hears a finished range once', () => {
    render(<Host />);
    fireEvent.click(day(12));
    expect(heard.mock.calls).toEqual([[{ from: '2027-02-10', to: '2027-02-12' }]]);
  });

  it('a second tap on the start is a one-day range', () => {
    render(<Host />);
    fireEvent.click(day(10));
    expect(heard).toHaveBeenLastCalledWith({ from: '2027-02-10', to: '2027-02-10' });
  });

  it('a second tap on the start is no range when told not', () => {
    render(<Host allowSameDayRange={false} />);
    fireEvent.click(day(10));
    expect(heard).not.toHaveBeenCalled();
  });

  it('refuses a tapped range over the cap', () => {
    render(<Host maxRangeDays={5} />);
    fireEvent.click(day(20));
    expect(heard).not.toHaveBeenCalled();
    fireEvent.click(day(14));
    expect(heard).toHaveBeenLastCalledWith({ from: '2027-02-10', to: '2027-02-14' });
  });

  it('leaves out the neighbouring months’ days when told', () => {
    const { rerender } = render(<Host />);
    expect(screen.queryAllByTestId('calendar-outside-placeholder')).toHaveLength(0);
    rerender(<Host showOutsideDays={false} />);
    expect(screen.queryAllByTestId('calendar-outside-placeholder')).not.toHaveLength(0);
  });

  it('rings today when told', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 1, 16, 12) });
    const html = (props: HostProps): string => {
      const { unmount } = render(<Host {...props} />);
      const drawn = day(16).innerHTML;
      unmount();
      return drawn;
    };
    expect(html({ todayIndicator: 'ring' })).not.toBe(html({}));
  });

  it('starts the week on the day it is told', () => {
    const firstOf = (): string => within(month()).getAllByRole('columnheader')[0]?.textContent ?? '';
    const { rerender } = render(<Host />);
    expect(firstOf()).toMatch(/^S/);
    rerender(<Host weekStartsOn={1} />);
    expect(firstOf()).toMatch(/^M/);
  });

  it('names the months in the language it is told', () => {
    render(<Host locale="pt-BR" />);
    expect(screen.getByTestId('calendar-header')).toHaveTextContent('Fevereiro de 2027');
  });

  it('draws no paper of the calendar’s own', () => {
    render(<Host />);
    expect(screen.getByTestId('calendar-container')).toHaveStyle({ paddingTop: '0px', boxShadow: 'none' });
  });

  it('lets one month pass its own width only when it fills a page', () => {
    const { rerender } = render(<Host fieldsPlacement="beside" fullWidth />);
    const filled = getComputedStyle(month()).maxWidth;
    rerender(<Host fieldsPlacement="beside" />);
    expect(getComputedStyle(month()).maxWidth).not.toBe(filled);
  });
});

describe('DateRangePicker (native): the entries and the fields', () => {
  it('names the group, and points a refused entry at its reason', () => {
    render(<Host maxRangeDays={5} messages={{ quickRanges: 'Atalhos' }} />);
    const group = screen.getByRole('group', { name: 'Atalhos' });
    const refused = within(group).getByTestId('date-range-picker-quick-last-30-days');
    const reason = document.getElementById(refused.getAttribute('aria-describedby') ?? '');
    expect(reason).toHaveTextContent(/5/);
    expect(refused).toContainElement(reason);
  });

  it('rings the entry a keyboard lands on', () => {
    render(<Host />);
    const entry = screen.getByTestId('date-range-picker-quick-today');
    // jsdom matches `:focus-visible` to nothing on its own.
    vi.spyOn(entry, 'matches').mockReturnValue(true);
    // eslint-disable-next-line test-flakiness/no-focus-check -- a synchronous event inside act; the ring is the assertion, not where the focus is.
    fireEvent.focus(entry);
    expect(entry).toHaveStyle({ outlineWidth: '2px', outlineColor: theme.palette.primary.main });
    fireEvent.blur(entry);
    expect(entry).not.toHaveStyle({ outlineWidth: '2px' });
  });

  it('keeps the applied day when a half-typed one is left', () => {
    render(<Host />);
    const from = screen.getByTestId('date-range-picker-from');
    fireEvent.change(from, { target: { value: '12' } });
    fireEvent.blur(from);
    expect(from).toHaveValue('10/02/2027');
  });
});
