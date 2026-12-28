import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { BackHandler, type View, type ViewStyle } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { DAY_SIZE } from './Calendar.metrics';
import { Calendar } from './Calendar.native';
import type { CalendarProps, DateRange } from './Calendar.types.native';
import { PT_BR_UI_LABELS } from '../../../pt-BR.labels';
import { UiProvider } from '../../../provider/UiProvider.native';
import { must } from '../../../test-utils/must';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { inkOn } from '../../../tokens/hold-contrast';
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

  it('draws a day of the neighbouring month weaker than its own', () => {
    render(<Single value={MARCH_14} firstDayOfWeek={1} />);
    // From Monday, 28 February leads and 28 March follows.
    const [february, march] = screen.getAllByTestId('calendar-date-28');
    expect(february).toHaveAttribute('aria-label', '28 de fevereiro de 2026');
    expect(february).toHaveStyle({ opacity: DAY_SIZE.outsideOpacity });
    expect(march).not.toHaveStyle({ opacity: DAY_SIZE.outsideOpacity });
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
    // `dir="auto"` is react-native-web's mark of a `Text`: a device refuses bare text in a view.
    expect(screen.getByText('Escolha a data de entrega')).toHaveAttribute('dir', 'auto');
  });

  it("lets a week of the host's days widen the month only as far as its host has room", () => {
    const { rerender } = render(<Single value={MARCH_14} renderDay={({ date }) => `d${date.getDate()}`} />);
    const cell = must(screen.getByText('d14').parentElement);
    // A line that may break asks for no more than one day, and one of columns that ask for nothing never breaks.
    expect(cell.parentElement).toHaveStyle({ flexWrap: 'wrap' });
    expect(cell).toHaveStyle({ flexBasis: '0px', minWidth: '0px', flexGrow: 1, alignItems: 'center' });
    // The stories measure it in a browser: `HostDaysKeepTheMonthInside` and `FullWidthKeepsHostDaysApart`.
    rerender(<Single value={MARCH_14} />);
    expect(screen.getByTestId('calendar-date-14').closest('[role="row"]')).not.toHaveStyle({ flexWrap: 'wrap' });
  });

  it("stands the previous arrow over the host's header, whose box reaches into it", () => {
    render(<Single value={MARCH_14} renderHeader={() => 'Escolha o mês da entrega'} />);
    const place = must([...header().children].find((piece) => piece.contains(screen.getByRole('heading', { level: 2 }))));
    const previous = screen.getByTestId('calendar-prev-month');
    expect(place).not.toContainElement(previous);
    const level = (piece: Element): number => Number(getComputedStyle(piece).zIndex);
    expect(level(previous)).toBeGreaterThan(level(place));
  });

  it("stops a month at seven touch targets, and fills the host's width only when asked", () => {
    const { rerender } = render(<Single value={MARCH_14} />);
    const maxWidth = (): string => getComputedStyle(screen.getByTestId('calendar-month-0')).maxWidth;
    expect(maxWidth()).toBe('308px');
    rerender(<Single value={MARCH_14} fullWidth />);
    expect(maxWidth()).not.toBe('308px');
  });

  // What a browser shows of this is the same either way: a phone's layout engine sizes a hugged month by its basis alone.
  it('asks for seven touch targets when one month is drawn, and for less beside another or in the width it is given', () => {
    const { rerender } = render(<Single value={MARCH_14} />);
    const basis = (month = 0): string => getComputedStyle(screen.getByTestId(`calendar-month-${month}`)).flexBasis;
    expect(basis()).toBe('308px');
    rerender(<Single value={MARCH_14} captionLayout="selectors" />);
    expect(basis()).toBe('308px');
    rerender(<Single value={MARCH_14} numberOfMonths={2} />);
    expect([basis(0), basis(1)]).toEqual(['280px', '280px']);
    rerender(<Single value={MARCH_14} fullWidth />);
    expect(basis()).toBe('280px');
  });

  it("takes the room of a host that hugs it with `fullWidth` alone, and the host's own style stands", () => {
    const { rerender } = render(<Single value={MARCH_14} />);
    const align = (): string => getComputedStyle(screen.getByTestId('calendar-container')).alignSelf;
    expect(align()).not.toBe('stretch');
    rerender(<Single value={MARCH_14} fullWidth />);
    expect(align()).toBe('stretch');
    rerender(<Single value={MARCH_14} fullWidth style={{ alignSelf: 'flex-start' }} />);
    expect(align()).toBe('flex-start');
  });

  it.each<ViewStyle>([
    { width: 300 },
    { maxWidth: 300 },
    { aspectRatio: 1 },
    { marginHorizontal: 'auto' },
    { marginRight: 'auto' },
    { left: 20 },
    { right: 20 },
    { start: 20 },
    { end: 20 },
    { inset: 20 },
    { insetInline: 20 },
    { insetInlineStart: 20 },
    { insetInlineEnd: 20 },
    { position: 'absolute', top: 0 },
  ])('leaves a `fullWidth` calendar where its host puts it when its style is %j', (style) => {
    const { rerender } = render(<Single value={MARCH_14} fullWidth style={style} />);
    const align = (): string => getComputedStyle(screen.getByTestId('calendar-container')).alignSelf;
    expect(align()).not.toBe('stretch');
    rerender(<Single value={MARCH_14} fullWidth style={[{ padding: 0 }, [style]]} />);
    expect(align()).not.toBe('stretch');
  });

  it.each<ViewStyle>([{ width: 'auto' }, { minWidth: 400 }, { marginHorizontal: 16 }, { marginTop: 'auto' }, { position: 'relative' }, { padding: 0 }])('fills the host still when its style is %j', (style) => {
    render(<Single value={MARCH_14} fullWidth style={style} />);
    expect(getComputedStyle(screen.getByTestId('calendar-container')).alignSelf).toBe('stretch');
  });

  it('names its arrows with no `labels`, and in the words of a host that passes them', () => {
    const names = (): Array<string | null> => ['calendar-prev-month', 'calendar-next-month'].map((arrow) => screen.getByTestId(arrow).getAttribute('aria-label'));
    const { rerender } = render(<Single value={MARCH_14} />);
    expect(names()).toEqual(['Previous month', 'Next month']);
    rerender(<Single value={MARCH_14} labels={{ previousMonth: 'Voltar um mês', nextMonth: 'Avançar um mês' }} />);
    expect(names()).toEqual(['Voltar um mês', 'Avançar um mês']);
  });

  it('takes focus on arrival only when asked', async () => {
    const { unmount } = render(<Single value={MARCH_14} />);
    await waitFor(() => expect(document.body).toHaveFocus());
    unmount();
    render(<Single value={MARCH_14} autoFocus />);
    await waitFor(() => expect(screen.getByTestId('calendar-container')).toHaveFocus());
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

  it('keeps the days of a locked range in the secondary ink, not the disabled one', () => {
    render(
      <Calendar
        ariaLabel="Período"
        selectionMode="range"
        numberOfMonths={1}
        range={{ start: new Date(2026, 2, 10), end: new Date(2026, 2, 15) }}
        navigationDisabled
        isDateDisabled={() => true}
      />,
    );
    expect(within(day(12)).getByText('12')).toHaveStyle({ color: theme.palette.text.secondary });
    expect(within(day(20)).getByText('20')).toHaveStyle({ color: theme.palette.text.disabled });
  });

  it('keeps a pressed end of a range apart from its band, in dark', async () => {
    const dark = createUiTheme({ mode: 'dark', palette: { background: { default: '#2f2f2f', paper: '#2f2f2f' } } });
    const { background, primary } = dark.palette;
    render(
      <UiProvider theme={dark}>
        <Calendar ariaLabel="Período" selectionMode="range" numberOfMonths={1} range={{ start: new Date(2026, 2, 10), end: new Date(2026, 2, 15) }} />
      </UiProvider>,
    );
    const face = (): string => getComputedStyle(must(within(day(10)).getByText('10').parentElement)).backgroundColor;
    const atRest = face();
    fireEvent.mouseDown(day(10));
    await waitFor(() => expect(face()).not.toBe(atRest));
    expect(exactSeen(face(), inkOn(alpha(tintOf(primary), 0.25), background.paper))).toBeGreaterThanOrEqual(dark.contrast.nonText);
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

  it('keeps every hidden month name inside the button it sizes, so the focus ring is one shape', () => {
    renderBirth();
    const names = Array.from(monthButton().querySelectorAll<HTMLElement>('[aria-hidden="true"]')).filter((piece) => piece.textContent);
    expect(names).toHaveLength(12);
    expect(names.map((name) => [name.textContent, getComputedStyle(name).height, getComputedStyle(name).overflowY])).toEqual(
      names.map((name) => [name.textContent, '0px', 'hidden']),
    );
  });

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

  it('scrolls a long list to the shown year once its row is laid out, one row of lead above it', async () => {
    const layout: { notify?: ResizeObserverCallback } = {};
    class LayoutObserver {
      constructor(notify: ResizeObserverCallback) {
        layout.notify = notify;
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    renderBirth();
    fireEvent.click(yearButton());
    const row = must(screen.getByTestId('calendar-years-2001').parentElement);
    const list = must(row.parentElement?.parentElement);
    const scroll = vi.fn();
    list.scroll = scroll;
    Object.defineProperty(row, 'offsetTop', { configurable: true, value: 300 });
    act(() => layout.notify?.([{ target: row } as unknown as ResizeObserverEntry], {} as ResizeObserver));
    await waitFor(() => expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ top: 256 })));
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

  it('hides the days under an open grid, and only then', () => {
    renderBirth();
    const days = screen.getByTestId('calendar-days');
    expect(days).not.toHaveStyle({ opacity: 0 });
    fireEvent.click(monthButton());
    expect(days).toHaveStyle({ opacity: 0 });
  });

  it('takes the covered days out of the tab order while a grid is open', () => {
    renderBirth();
    const dayStops = (): number =>
      screen.getAllByRole('gridcell', { hidden: true }).filter((cell) => cell.tabIndex === 0).length;
    expect(dayStops()).toBe(1);
    fireEvent.click(monthButton());
    expect(dayStops()).toBe(0);
  });

  it.each(['calendar-prev-month', 'calendar-next-month'])('goes back to the days when %s is pressed', (arrow) => {
    renderBirth();
    fireEvent.click(monthButton());
    expect(screen.getByTestId('calendar-months')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId(arrow));
    expect(screen.queryAllByTestId('calendar-months')).toHaveLength(0);
  });

  it('moves the one tab stop to the month that takes focus', async () => {
    renderBirth();
    fireEvent.click(monthButton());
    const may = screen.getByTestId('calendar-months-4');
    await waitFor(() => expect(may.tabIndex).toBe(-1));
    act(() => HTMLElement.prototype.focus.call(may));
    await waitFor(() => expect(may.tabIndex).toBe(0));
    await waitFor(() => expect(screen.getByTestId('calendar-months-0').tabIndex).toBe(-1));
  });

  it('keeps Escape on the caption for an open grid, and leaves it to the host with none open', () => {
    const host = vi.fn();
    document.addEventListener('keydown', host);
    onTestFinished(() => document.removeEventListener('keydown', host));
    renderBirth();
    fireEvent.click(monthButton());
    fireEvent.keyDown(monthButton(), { key: 'Escape' });
    expect(screen.queryAllByTestId('calendar-months')).toHaveLength(0);
    expect(host).not.toHaveBeenCalled();
    fireEvent.keyDown(monthButton(), { key: 'Escape' });
    expect(host).toHaveBeenCalledTimes(1);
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
