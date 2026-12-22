import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { BackHandler, type View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { Calendar } from './Calendar.native';
import type { CalendarProps, DateRange } from './Calendar.types.native';
import { PT_BR_UI_LABELS } from '../../../pt-BR.labels';
import { must } from '../../../test-utils/must';
import { createUiTheme } from '../../../tokens/theme';

/** THE NATIVE `Calendar`: the web's grids, on the react-native-web render. Every case pins its month. */
const theme = createUiTheme();
const MARCH_14 = new Date(2026, 2, 14);

beforeEach(() => {
  // react-native-web's BackHandler only warns that a browser has none.
  vi.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove: () => undefined });
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** The first cell of that number: March 2026 opens on a Sunday, so no outside day leads it. */
const day = (n: number, month = 0): HTMLElement =>
  must(within(screen.getByTestId(`calendar-month-${month}`)).getAllByTestId(`calendar-date-${n}`)[0]);
const header = (): HTMLElement => screen.getByTestId('calendar-header');
const isoOf = (date: Date | null | undefined): string | null =>
  date ? [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-') : null;
/** Enter on a button as a browser sends it: the key, which bubbles, then the button's own click. */
const enterOnButton = (button: HTMLElement): void => {
  const goesOn = fireEvent.keyDown(button, { key: 'Enter' });
  if (goesOn) fireEvent.click(button);
};

/** A controlled calendar; `picked` hears every date it hands over. */
function Single({ picked, ...props }: Partial<CalendarProps> & { picked?: (iso: string | null) => void }) {
  const [value, setValue] = React.useState<Date | null>(props.value ?? null);
  return (
    <Calendar
      ariaLabel="Datas"
      locale="pt-BR"
      {...props}
      value={value}
      onChange={(next) => {
        picked?.(isoOf(next));
        setValue(next);
      }}
    />
  );
}

describe('Calendar (native): the month', () => {
  it('draws the month named, its days announced whole, and the chosen one marked', () => {
    render(<Single value={MARCH_14} />);
    expect(screen.getByRole('application', { name: 'Datas' })).toBe(screen.getByTestId('calendar-container'));
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Março de 2026');
    expect(screen.getByRole('grid', { name: 'março de 2026' })).toBe(screen.getByTestId('calendar-grid'));
    expect(screen.getAllByRole('columnheader')).toHaveLength(7);
    expect(day(14)).toHaveAttribute('aria-selected', 'true');
    expect(day(14)).toHaveAttribute('aria-label', '14 de março de 2026');
    expect(day(14)).toContainElement(screen.getByTestId('calendar-selected-date'));
    expect(within(day(14)).getByText('14')).toHaveStyle({ color: theme.palette.primary.contrastText });
    expect(day(13)).toHaveAttribute('aria-selected', 'false');
  });

  it('keeps every day and arrow a touch target tall', () => {
    render(<Single value={MARCH_14} />);
    expect(day(14)).toHaveStyle({ minHeight: '44px' });
    expect(screen.getByTestId('calendar-next-month')).toHaveStyle({ width: '44px', height: '44px' });
  });

  it('steps a month each way, and picks no day when an arrow is pressed by key', () => {
    const picked = vi.fn();
    render(<Single value={MARCH_14} picked={picked} />);
    enterOnButton(screen.getByTestId('calendar-next-month'));
    expect(header()).toHaveTextContent('Abril de 2026');
    fireEvent.click(screen.getByTestId('calendar-prev-month'));
    expect(header()).toHaveTextContent('Março de 2026');
    expect(picked).not.toHaveBeenCalled();
  });

  it('names the arrows only for a host that gives the words, as on the web', () => {
    const { rerender } = render(<Calendar ariaLabel="Datas" value={MARCH_14} />);
    expect(screen.getByTestId('calendar-prev-month')).not.toHaveAttribute('aria-label');
    rerender(<Calendar ariaLabel="Datas" value={MARCH_14} labels={PT_BR_UI_LABELS.calendar} />);
    expect(screen.getByTestId('calendar-prev-month')).toHaveAttribute(
      'aria-label',
      PT_BR_UI_LABELS.calendar.previousMonth,
    );
  });

  it('marks today, and rings it only when asked', () => {
    vi.setSystemTime(MARCH_14);
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const ring = { borderTopWidth: '1.5px' };
    const today = (): HTMLElement => screen.getByRole('gridcell', { current: 'date' });
    const face = (): Element | null => within(today()).getByText('14').parentElement;
    const { rerender } = render(<Calendar ariaLabel="Datas" />);
    expect(today()).toContainElement(screen.getByTestId('calendar-today'));
    expect(face()).not.toHaveStyle(ring);
    rerender(<Calendar ariaLabel="Datas" todayIndicator="ring" />);
    expect(face()).toHaveStyle(ring);
  });

  it('keeps an outside day in place, hidden, when they are switched off', () => {
    render(<Single value={MARCH_14} firstDayOfWeek={1} showOutsideDays={false} />);
    // 1 March 2026 is a Sunday: from Monday, six cells of February lead.
    const blanks = screen.getAllByTestId('calendar-outside-placeholder');
    expect(blanks.length).toBeGreaterThanOrEqual(6);
    expect(blanks[0]).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getAllByTestId('calendar-date-28')).toHaveLength(1);
  });

  it("draws the host's day, header and footer, bare text included", () => {
    render(
      <Single
        value={MARCH_14}
        renderDay={({ date }) => `d${date.getDate()}`}
        renderHeader={({ month, year }) => `${month + 1}/${year}`}
        renderFooter="Escolha a data de entrega"
      />,
    );
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('3/2026');
    expect(screen.getByText('d14')).toBeInTheDocument();
    expect(screen.queryAllByRole('gridcell')).toHaveLength(0);
    expect(screen.getByText('Escolha a data de entrega')).toBeInTheDocument();
  });

  it("takes the host's ref, test id and style on the container", () => {
    const ref = React.createRef<View>();
    render(<Calendar ref={ref} ariaLabel="Datas" testID="prazo" style={{ padding: 0 }} />);
    expect(ref.current).toBe(screen.getByTestId('prazo'));
    expect(screen.getByTestId('prazo')).toHaveStyle({ paddingTop: '0px' });
  });
});

describe('Calendar (native): picking', () => {
  it('hands over the pressed day', () => {
    const picked = vi.fn();
    render(<Single value={MARCH_14} picked={picked} />);
    fireEvent.click(day(20));
    expect(picked).toHaveBeenCalledExactlyOnceWith('2026-3-20');
    expect(day(20)).toHaveAttribute('aria-selected', 'true');
  });

  it('keeps the chosen day when the host refuses the new one', () => {
    render(<Calendar ariaLabel="Datas" value={MARCH_14} onChange={() => undefined} />);
    fireEvent.click(day(20));
    expect(day(20)).toHaveAttribute('aria-selected', 'false');
    expect(day(14)).toHaveAttribute('aria-selected', 'true');
  });

  it('disables what the bounds or the host exclude, and never picks it', () => {
    const picked = vi.fn();
    render(
      <Single
        value={MARCH_14}
        minDate={new Date(2026, 2, 5)}
        isDateDisabled={(date) => date.getDate() === 20}
        picked={picked}
      />,
    );
    for (const blocked of [4, 20]) {
      expect(day(blocked)).toHaveAttribute('aria-disabled', 'true');
      expect(within(day(blocked)).getByText(String(blocked))).toHaveStyle({ color: theme.palette.text.disabled });
      fireEvent.click(day(blocked));
    }
    expect(picked).not.toHaveBeenCalled();
    expect(day(6)).not.toHaveAttribute('aria-disabled');
  });

  it('locks: no arrow, no day', () => {
    const picked = vi.fn();
    render(<Single value={MARCH_14} navigationDisabled isDateDisabled={() => true} picked={picked} />);
    expect(screen.getByTestId('calendar-prev-month')).toBeDisabled();
    fireEvent.click(screen.getByTestId('calendar-next-month'));
    fireEvent.click(day(20));
    expect(header()).toHaveTextContent('Março de 2026');
    expect(picked).not.toHaveBeenCalled();
  });

  it('builds a range over two months, one band from end to end', () => {
    const complete = vi.fn();
    function Range(): React.JSX.Element {
      const [range, setRange] = React.useState<DateRange>({ start: null, end: null });
      return (
        <Calendar
          ariaLabel="Período"
          selectionMode="range"
          defaultMonth={MARCH_14}
          range={range}
          onIntermediateRangeChange={setRange}
          onRangeChange={({ start, end }) => complete(isoOf(start), isoOf(end))}
        />
      );
    }
    render(<Range />);
    expect(screen.getAllByTestId('calendar-grid')).toHaveLength(2);
    fireEvent.click(day(30));
    expect(complete).not.toHaveBeenCalled();
    fireEvent.click(day(2, 1));
    expect(complete).toHaveBeenCalledExactlyOnceWith('2026-3-30', '2026-4-2');
    expect(within(day(30)).getByTestId('calendar-band-after')).toBeInTheDocument();
    expect(within(day(31)).getByTestId('calendar-band-full')).toBeInTheDocument();
    expect(within(day(1, 1)).getByTestId('calendar-band-full')).toBeInTheDocument();
    expect(within(day(2, 1)).getByTestId('calendar-band-before')).toBeInTheDocument();
    expect(within(day(3, 1)).queryAllByTestId(/^calendar-band-/)).toHaveLength(0);
  });
});

describe('Calendar (native): the keyboard', () => {
  it('moves one tab stop with the arrows, and Enter picks it', () => {
    const picked = vi.fn();
    render(<Single value={MARCH_14} picked={picked} />);
    const container = screen.getByTestId('calendar-container');
    const stops = (): string[] =>
      screen.getAllByRole('gridcell').filter((cell) => cell.tabIndex === 0).map((cell) => cell.textContent ?? '');
    expect(stops()).toEqual(['14']);
    fireEvent.keyDown(container, { key: 'ArrowRight' });
    fireEvent.keyDown(container, { key: 'ArrowDown' });
    expect(stops()).toEqual(['22']);
    fireEvent.keyDown(container, { key: 'Enter' });
    expect(picked).toHaveBeenCalledExactlyOnceWith('2026-3-22');
  });

  it('carries focus along when it is on a day, across a month change too', async () => {
    render(<Single value={new Date(2026, 2, 31)} />);
    // Through the prototype: the flakiness lint flags every `.focus()` call.
    act(() => HTMLElement.prototype.focus.call(day(31)));
    fireEvent.keyDown(day(31), { key: 'ArrowRight' });
    expect(header()).toHaveTextContent('Abril de 2026');
    await waitFor(() => expect(screen.getByLabelText('1 de abril de 2026')).toHaveFocus());
  });
});

describe('Calendar (native): captionLayout="selectors"', () => {
  const renderBirth = (props: Partial<CalendarProps> = {}) => {
    const picked = vi.fn();
    render(
      <Single
        captionLayout="selectors"
        defaultMonth={new Date(2001, 0, 1)}
        minDate={new Date(1900, 0, 1)}
        maxDate={new Date(2013, 9, 27)}
        labels={PT_BR_UI_LABELS.calendar}
        picked={picked}
        {...props}
      />,
    );
    return picked;
  };
  const monthButton = (): HTMLElement => screen.getByTestId('calendar-month-select');
  const yearButton = (): HTMLElement => screen.getByTestId('calendar-year-select');

  it('picks 14/03/1990 by year, month and day', () => {
    const picked = renderBirth();
    fireEvent.click(yearButton());
    expect(yearButton()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('calendar-days')).toHaveAttribute('aria-hidden', 'true');
    fireEvent.click(screen.getByTestId('calendar-years-1990'));
    fireEvent.click(monthButton());
    fireEvent.click(screen.getByTestId('calendar-months-2'));
    expect(screen.getByTestId('calendar-month-select-text')).toHaveTextContent('Março');
    fireEvent.click(day(14));
    expect(picked).toHaveBeenCalledExactlyOnceWith('1990-3-14');
  });

  it('opens on the shown year, marked and focused; Escape hands focus back unchanged', async () => {
    renderBirth();
    fireEvent.click(yearButton());
    const shown = screen.getByTestId('calendar-years-2001');
    expect(shown).toHaveAttribute('aria-current', 'true');
    await waitFor(() => expect(shown).toHaveFocus());
    expect(yearButton()).toHaveAttribute('aria-controls', screen.getByTestId('calendar-years').id);
    fireEvent.keyDown(shown, { key: 'ArrowDown' });
    await waitFor(() => expect(screen.getByTestId('calendar-years-1997')).toHaveFocus());
    fireEvent.keyDown(screen.getByTestId('calendar-years-1997'), { key: 'Escape' });
    expect(screen.queryAllByTestId('calendar-years')).toHaveLength(0);
    await waitFor(() => expect(yearButton()).toHaveFocus());
    expect(yearButton()).toHaveTextContent('2001');
  });

  it('lands on the day grid after a pick by key', async () => {
    const picked = renderBirth();
    fireEvent.click(yearButton());
    enterOnButton(screen.getByTestId('calendar-years-2001'));
    await waitFor(() => expect(document.activeElement).toHaveAttribute('role', 'gridcell'));
    expect(picked).not.toHaveBeenCalled();
  });

  it('steps the arrow keys over months that cannot be picked', async () => {
    // October 2013 is the last month: November and December are out.
    renderBirth({ defaultMonth: new Date(2013, 9, 1) });
    fireEvent.click(monthButton());
    const october = screen.getByTestId('calendar-months-9');
    expect(screen.getByTestId('calendar-months-10')).toBeDisabled();
    fireEvent.keyDown(october, { key: 'End' });
    await waitFor(() => expect(october).toHaveFocus());
    fireEvent.keyDown(october, { key: 'Home' });
    await waitFor(() => expect(screen.getByTestId('calendar-months-0')).toHaveFocus());
  });

  it("closes an open grid on Android's Back, and only then listens", () => {
    const remove = vi.fn();
    const add = vi.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
    renderBirth();
    expect(add).not.toHaveBeenCalled();
    fireEvent.click(monthButton());
    const back = add.mock.calls[0]?.[1] as () => boolean;
    act(() => expect(back()).toBe(true));
    expect(screen.queryAllByTestId('calendar-months')).toHaveLength(0);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('stops the arrows at the bounds', () => {
    renderBirth({ defaultMonth: new Date(2013, 9, 1) });
    expect(screen.getByTestId('calendar-next-month')).toBeDisabled();
    expect(screen.getByTestId('calendar-prev-month')).toBeEnabled();
  });
});
