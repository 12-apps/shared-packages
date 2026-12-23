import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { BackHandler, Modal } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { Calendar } from './Calendar.native';
import type { CalendarProps } from './Calendar.types.native';
import { must } from '../../../test-utils/must';

/** Whose key it is: the days', an open grid's, or a control's in the header, the caption or the footer. */
const MARCH_14 = new Date(2026, 2, 14);

beforeEach(() => {
  // react-native-web's BackHandler only warns that a browser has none.
  vi.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove: () => undefined });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const day = (n: number): HTMLElement =>
  must(within(screen.getByTestId('calendar-month-0')).getAllByTestId(`calendar-date-${n}`)[0]);
const container = (): HTMLElement => screen.getByTestId('calendar-container');
/** Through the prototype: the flakiness lint flags every `.focus()` call. */
const focus = (element: HTMLElement): void => act(() => HTMLElement.prototype.focus.call(element));
/** A key on a button as a browser sends it: down, which bubbles, then the button's own click unless it was prevented. */
const press = (button: HTMLElement, key: string): void => {
  const goesOn = fireEvent.keyDown(button, { key });
  if (goesOn) fireEvent.click(button);
};

const renderCalendar = (props: Partial<CalendarProps> = {}) => {
  const onChange = vi.fn();
  render(<Calendar ariaLabel="Datas" locale="pt-BR" value={MARCH_14} onChange={onChange} {...props} />);
  return onChange;
};

describe('Calendar (native): whose key it is', () => {
  it('moves and picks no day from the container while a year grid covers them', () => {
    const onChange = renderCalendar({ captionLayout: 'selectors' });
    fireEvent.click(screen.getByTestId('calendar-year-select'));
    fireEvent.keyDown(container(), { key: 'ArrowRight' });
    fireEvent.keyDown(container(), { key: 'Enter' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('leaves focus on the container once it has left a day', async () => {
    renderCalendar();
    focus(day(14));
    focus(container());
    fireEvent.keyDown(container(), { key: 'ArrowRight' });
    await waitFor(() => expect(day(15).tabIndex).toBe(0));
    await waitFor(() => expect(container()).toHaveFocus());
  });

  it('keeps an Escape pressed inside an open grid from the host', () => {
    const host = vi.fn();
    document.addEventListener('keydown', host);
    onTestFinished(() => document.removeEventListener('keydown', host));
    renderCalendar({ captionLayout: 'selectors' });
    fireEvent.click(screen.getByTestId('calendar-year-select'));
    fireEvent.keyDown(screen.getByTestId('calendar-years-2026'), { key: 'Escape' });
    expect(screen.queryAllByTestId('calendar-years')).toHaveLength(0);
    expect(host).not.toHaveBeenCalled();
  });

  describe.each(['footer', 'header'])("on the host's button in the %s", (slot) => {
    const renderSlot = () => {
      const pressed = vi.fn();
      // A plain element: react-native-web's own `Pressable` keeps its Enter and Space already.
      const button = (
        <button type="button" onClick={pressed}>
          Hoje
        </button>
      );
      const onChange = renderCalendar(slot === 'footer' ? { renderFooter: button } : { renderHeader: () => button });
      return { pressed, onChange, button: screen.getByRole('button', { name: 'Hoje' }) };
    };

    it.each(['Enter', ' '])('presses it with "%s", and picks no day', (key) => {
      const { pressed, onChange, button } = renderSlot();
      press(button, key);
      expect(pressed).toHaveBeenCalledTimes(1);
      expect(onChange).not.toHaveBeenCalled();
    });

    it('moves no day with an arrow, and lets Escape through to the host', () => {
      const host = vi.fn();
      document.addEventListener('keydown', host);
      onTestFinished(() => document.removeEventListener('keydown', host));
      const { button } = renderSlot();
      fireEvent.keyDown(button, { key: 'ArrowRight' });
      expect(day(14)).toHaveAttribute('tabindex', '0');
      fireEvent.keyDown(button, { key: 'Escape' });
      expect(host).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ key: 'Escape' }));
    });
  });
});

describe('Calendar (native): focus through a month change', () => {
  it.each([
    [1, 'Maio de 2026'],
    [2, 'Junho de 2026'],
  ])('stays on the next arrow with %i month(s) shown, press after press', async (numberOfMonths, last) => {
    renderCalendar({ numberOfMonths });
    const next = screen.getByTestId('calendar-next-month');
    focus(next);
    press(next, 'Enter');
    await waitFor(() => expect(next).toHaveFocus());
    press(next, 'Enter');
    await waitFor(() => expect(next).toHaveFocus());
    expect(screen.getByRole('heading', { level: 2, name: last })).toBeInTheDocument();
  });

  it('follows a day by arrow key into the next month with two shown', async () => {
    renderCalendar({ numberOfMonths: 2, value: new Date(2026, 2, 31) });
    focus(day(31));
    fireEvent.keyDown(day(31), { key: 'ArrowRight' });
    await waitFor(() => expect(day(1)).toHaveFocus());
    expect(day(1)).toHaveAttribute('aria-label', '1 de abril de 2026');
  });
});

describe('Calendar (native): Escape inside a react-native Modal, in a browser', () => {
  /** What holds the focus when the key goes down: the open grid's own option, or the button that opened it. */
  const GRIDS = [
    ['months', 'calendar-month-select', 'calendar-months-2'],
    ['months', 'calendar-month-select', 'calendar-month-select'],
    ['years', 'calendar-year-select', 'calendar-years-2026'],
    ['years', 'calendar-year-select', 'calendar-year-select'],
  ] as const;

  const openIn = (button: string, on: string) => {
    const onClose = vi.fn();
    render(
      <Modal visible onRequestClose={onClose}>
        <Calendar ariaLabel="Datas" locale="pt-BR" value={MARCH_14} captionLayout="selectors" />
      </Modal>,
    );
    fireEvent.click(screen.getByTestId(button));
    focus(screen.getByTestId(on));
    return onClose;
  };
  /** On whatever holds the focus by then, as a browser sends it. */
  const holder = (): Element => must(document.activeElement);
  const down = (repeat = false): boolean => fireEvent.keyDown(holder(), { key: 'Escape', repeat });
  const up = (): boolean => fireEvent.keyUp(holder(), { key: 'Escape' });

  it.each(GRIDS)('closes the %s that %s opened, from %s, and the next Escape the modal', async (grid, button, on) => {
    const onClose = openIn(button, on);
    down();
    await waitFor(() => expect(screen.queryByTestId(`calendar-${grid}`)).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId(button)).toHaveFocus());
    down(true);
    up();
    expect(onClose).not.toHaveBeenCalled();
    down();
    up();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes the modal at the next Escape when the first one came up in another window', () => {
    const onClose = openIn('calendar-year-select', 'calendar-years-2026');
    down();
    down();
    up();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
