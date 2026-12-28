import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, BackHandler, Platform, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DateRangePicker } from './DateRangePicker.native';
import { createQuickRanges } from './DateRangePicker.quick';
import type { DateRangeChangeMeta, DateRangeDraft, DateRangePickerProps } from './DateRangePicker.types.native';
import { createUiTheme } from '../../../tokens/theme';
import { Dialog } from '../../feedback/Dialog/Dialog.native';

/** THE NATIVE `DateRangePicker`: three views of one range, on the react-native-web render. */
const theme = createUiTheme();
const NOW = new Date('2026-08-11T02:00:00.000Z');
const SEED: DateRangeDraft = { from: '2026-08-05', to: '2026-08-12' };

beforeEach(() => {
  vi.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove: () => undefined });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The browser's window; react-native-web reads it off `documentElement`. */
function windowOf(width: number): void {
  vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(width);
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

/** Every view reports `width` before the first paint. */
function rowOf(width: number): void {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width);
}

type HostProps = Partial<Omit<DateRangePickerProps, 'value' | 'onChange'>> & {
  initial?: DateRangeDraft;
  heard?: (next: DateRangeDraft, meta: DateRangeChangeMeta) => void;
  /** What the host makes of a range before it keeps it. */
  keep?: (next: DateRangeDraft) => DateRangeDraft | null;
};

/** Controlled the way a caller controls it. */
function Host({ initial = SEED, heard, keep = (next) => next, ...props }: HostProps): React.JSX.Element {
  const [value, setValue] = React.useState(initial);
  return (
    <>
      <DateRangePicker
        now={NOW}
        timeZone="UTC"
        numberOfMonths={1}
        testID="drp"
        {...props}
        value={value}
        onChange={(next, meta) => {
          heard?.(next, meta);
          const kept = keep(next);
          if (kept) setValue(kept);
        }}
      />
      <button type="button" onClick={() => setValue({ from: '2026-01-10', to: '2026-01-12' })}>
        outside
      </button>
    </>
  );
}

const root = (): HTMLElement => screen.getByTestId('drp');
const frame = (): HTMLElement => screen.getByTestId('drp-frame');
const field = (which: 'from' | 'to'): HTMLInputElement => screen.getByTestId<HTMLInputElement>(`drp-${which}`);
const quick = (id: string): HTMLElement => screen.getByTestId(`drp-quick-${id}`);
const status = (): HTMLElement => screen.getByTestId('drp-status');
const month = (): string => screen.getByTestId('calendar-header').textContent;
const day = (n: number): HTMLElement => screen.getByTestId(`calendar-date-${n}`);
const setText = (which: 'from' | 'to', value: string): void => {
  fireEvent.change(field(which), { target: { value } });
};

describe('DateRangePicker (native): three views of one range', () => {
  it('opens on the range it is given, in the fields, the months and the words', () => {
    render(<Host />);
    expect(field('from')).toHaveValue('05/08/2026');
    expect(field('to')).toHaveValue('12/08/2026');
    expect(month()).toBe('August 2026');
    expect(status()).toHaveTextContent(/2026/);
    expect(status()).toHaveAttribute('aria-live', 'polite');
  });

  it('a quick range writes both fields, moves the months and stays pressed', () => {
    const heard = vi.fn();
    render(<Host heard={heard} />);
    expect(quick('this-quarter')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(quick('this-quarter'));
    expect(heard).toHaveBeenCalledWith(
      { from: '2026-07-01', to: '2026-08-11' },
      expect.objectContaining({ source: 'quick', quickRangeId: 'this-quarter' }),
    );
    expect(field('from')).toHaveValue('01/07/2026');
    expect(month()).toBe('July 2026');
    expect(quick('this-quarter')).toHaveAttribute('aria-pressed', 'true');
  });

  it('a typed day moves the months and keeps the other end', () => {
    const heard = vi.fn();
    render(<Host heard={heard} />);
    setText('from', '02/03/2026');
    expect(month()).toBe('March 2026');
    expect(heard).toHaveBeenLastCalledWith(
      { from: '2026-03-02', to: '2026-08-12' },
      expect.objectContaining({ source: 'from' }),
    );
  });

  it('the first tap of a range is heard, the second completes it, and the months do not move', () => {
    const heard = vi.fn();
    render(<Host heard={heard} />);
    fireEvent.click(day(20));
    expect(field('from')).toHaveValue('20/08/2026');
    expect(field('to')).toHaveValue('');
    const kept = screen.getByTestId('calendar-container');
    fireEvent.click(day(24));
    expect(field('to')).toHaveValue('24/08/2026');
    expect(heard).toHaveBeenLastCalledWith(
      { from: '2026-08-20', to: '2026-08-24' },
      expect.objectContaining({ source: 'calendar' }),
    );
    expect(screen.getByTestId('calendar-container')).toBe(kept);
  });

  it('marks a reversed pair on both fields and in the line, and swaps nothing', () => {
    render(<Host />);
    setText('to', '01/08/2026');
    expect(field('from')).toHaveAttribute('aria-invalid', 'true');
    expect(field('to')).toHaveAttribute('aria-invalid', 'true');
    expect(field('to')).toHaveAttribute('aria-describedby', status().id);
    expect(status()).toHaveStyle({ color: theme.palette.danger.main });
  });

  it('refuses a typed range over the cap', () => {
    render(<Host maxRangeDays={10} />);
    setText('to', '30/08/2026');
    expect(status()).toHaveTextContent(/10/);
    expect(field('to')).toHaveAttribute('aria-invalid', 'true');
  });

  it('refuses a quick range over the cap, with its reason in the entry', () => {
    const heard = vi.fn();
    render(<Host maxRangeDays={10} heard={heard} />);
    expect(quick('this-quarter')).toHaveAttribute('aria-disabled', 'true');
    expect(quick('this-quarter')).toHaveTextContent(/10/);
    fireEvent.click(quick('this-quarter'));
    expect(heard).not.toHaveBeenCalled();
    expect(quick('today')).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('reads today on the clock it is told', () => {
    const heard = vi.fn();
    render(<Host timeZone="America/Sao_Paulo" heard={heard} />);
    fireEvent.click(quick('today'));
    expect(heard.mock.calls[0]?.[0]).toEqual({ from: '2026-08-10', to: '2026-08-10' });
  });

  it('takes a start with no end as an answer with openEnd', () => {
    render(<Host initial={{ from: '2026-08-05', to: null }} openEnd messages={{ openEnded: 'Sem fim' }} />);
    expect(status()).toHaveTextContent('Sem fim');
  });
});

describe('DateRangePicker (native): what the host does with a pick', () => {
  it('shows nothing the host refused', () => {
    render(<Host keep={() => null} />);
    fireEvent.click(quick('this-quarter'));
    expect(field('from')).toHaveValue('05/08/2026');
    expect(quick('this-quarter')).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows the range the host kept instead of the one picked', () => {
    render(<Host keep={(next) => ({ from: next.from, to: '2026-07-10' })} />);
    fireEvent.click(quick('this-quarter'));
    expect(field('to')).toHaveValue('10/07/2026');
  });

  it('follows a range set from outside: the fields always, the months with renderFields', () => {
    render(<Host renderFields={() => 'campos'} />);
    fireEvent.click(screen.getByText('outside'));
    expect(month()).toBe('January 2026');
  });

  it('writes a range set from outside into its own fields', () => {
    render(<Host />);
    fireEvent.click(screen.getByText('outside'));
    expect(field('from')).toHaveValue('10/01/2026');
  });
});

describe('DateRangePicker (native): options', () => {
  it('disabled: a named group, no quick range, no day, no arrow, no field', () => {
    const heard = vi.fn();
    render(<Host disabled label="Período" heard={heard} />);
    expect(screen.getByRole('group', { name: 'Período' })).toBe(root());
    expect(root()).toHaveAttribute('aria-disabled', 'true');
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('drp-quick-list')).toBeNull();
    fireEvent.click(day(20));
    expect(heard).not.toHaveBeenCalled();
    expect(screen.getByTestId('calendar-next-month')).toBeDisabled();
    expect(field('from')).toHaveAttribute('readonly');
  });

  it('draws only the quick ranges it is given, and no column for none', async () => {
    const { rerender } = render(<Host quickRanges={createQuickRanges({ today: 'Hoje' }).slice(0, 1)} />);
    expect(within(screen.getByTestId('drp-quick-list')).getAllByRole('button')).toHaveLength(1);
    expect(quick('today')).toHaveTextContent('Hoje');
    rerender(<Host quickRanges={[]} />);
    await waitFor(() => expect(screen.queryByTestId('drp-quick-list')).toBeNull());
  });

  it("takes the caller's own fields, a bare string included", () => {
    render(<Host renderFields={({ placement, disabled }) => `${placement} ${String(disabled)}`} />);
    expect(screen.getByText('below false')).toBeInTheDocument();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('drp-from')).toBeNull();
  });

  it('names the arrows of its calendar with no `calendarLabels`', () => {
    render(<Host />);
    expect(['calendar-prev-month', 'calendar-next-month'].map((arrow) => screen.getByTestId(arrow).getAttribute('aria-label'))).toEqual(['Previous month', 'Next month']);
  });

  it('names the calendar and its arrows as told', () => {
    render(<Host messages={{ calendarLabel: 'Dias' }} calendarLabels={{ nextMonth: 'Próximo mês' }} />);
    expect(screen.getByRole('application', { name: 'Dias' })).toBeInTheDocument();
    expect(screen.getByLabelText('Próximo mês')).toBeInTheDocument();
  });

  it('puts its style on the root, over its own', () => {
    render(<Host style={{ padding: 0 }} />);
    expect(root()).toHaveStyle({ paddingTop: '0px' });
  });
});

describe('DateRangePicker (native): layout', () => {
  it('phone: one month under a row of pills that scrolls, each a touch target', () => {
    windowOf(390);
    render(<Host numberOfMonths={2} />);
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('calendar-month-1')).toBeNull();
    expect(quick('today')).toHaveStyle({ minHeight: '44px', borderTopLeftRadius: '9999px' });
    expect(quick('today').parentElement).toHaveStyle({ flexDirection: 'row' });
  });

  it('desktop: two months beside a column of quick ranges', () => {
    windowOf(1280);
    render(<Host numberOfMonths={undefined} />);
    expect(screen.getByTestId('calendar-month-1')).toBeInTheDocument();
    expect(quick('today').parentElement).toHaveStyle({ flexDirection: 'column', maxWidth: '200px' });
  });

  it.each([
    [1000, 'beside', 2],
    [800, 'below', 2],
    [600, 'beside', 1],
    [400, 'below', 1],
  ])('in a page %i wide: fields %s, %i month(s)', (width, placement, months) => {
    windowOf(1280);
    rowOf(width);
    render(<Host fieldsPlacement="beside" numberOfMonths={2} quickRanges={[]} />);
    expect(root()).toHaveAttribute('data-fields-placement', placement);
    expect(screen.queryAllByTestId(/^calendar-month-/)).toHaveLength(months);
  });

  it('counts the quick column before the months', () => {
    windowOf(1280);
    rowOf(1000);
    render(<Host fieldsPlacement="beside" numberOfMonths={2} />);
    expect(root()).toHaveAttribute('data-fields-placement', 'below');
  });

  it('fullWidth: the frame spans the row and gives up its side padding before its columns', () => {
    windowOf(390);
    rowOf(294);
    render(<Host fieldsPlacement="beside" fullWidth />);
    expect(frame()).toHaveStyle({ alignSelf: 'stretch', paddingLeft: '6px' });
  });

  it('fullWidth beside: the frame takes the rest, never less than its months', () => {
    windowOf(1920);
    rowOf(1400);
    render(<Host fieldsPlacement="beside" fullWidth numberOfMonths={2} quickRanges={[]} />);
    expect(frame()).toHaveStyle({ flexGrow: '1', minWidth: '666px' });
    expect(frame().nextElementSibling).toHaveStyle({ flexBasis: '320px' });
  });
});

describe('DateRangePicker (native): a live line on iOS', () => {
  it('speaks a change, and nothing it opened with', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios' as typeof Platform.OS);
    const speak = vi.fn();
    Object.assign(AccessibilityInfo, { announceForAccessibilityWithOptions: speak });
    render(<Host />);
    expect(speak).not.toHaveBeenCalled();
    setText('to', '01/08/2026');
    expect(speak).toHaveBeenCalledWith(status().textContent, { queue: true });
  });
});

describe('DateRangePicker (native): inside a dialog', () => {
  function Panel({ heard }: { heard?: (draft: DateRangeDraft) => void }): React.JSX.Element {
    const [open, setOpen] = React.useState(true);
    return (
      <>
        <button type="button" onClick={() => setOpen((was) => !was)}>
          toggle
        </button>
        <Dialog open={open} onClose={() => setOpen(false)} animationType="none">
          <Text>Período</Text>
          <Host heard={heard} />
        </Dialog>
      </>
    );
  }

  it('leaves Escape, a device’s Back, to the panel, and opens again on the kept range', async () => {
    const heard = vi.fn();
    render(<Panel heard={heard} />);
    fireEvent.click(day(20));
    fireEvent.keyUp(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('drp')).toBeNull());
    fireEvent.click(screen.getByText('toggle'));
    expect(field('from')).toHaveValue('05/08/2026');
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('is unmounted while a day is half typed, without a word', () => {
    const complain = vi.spyOn(console, 'error');
    render(<Panel />);
    setText('from', '1');
    fireEvent.click(screen.getByText('toggle'));
    expect(complain).not.toHaveBeenCalled();
  });
});
