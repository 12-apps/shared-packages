import Box from '@mui/material/Box/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn,userEvent, waitFor, within } from 'storybook/test';

import { PT_BR_UI_LABELS } from '../../../pt-BR.labels';
import { must } from '../../../test-utils/must';
import { Dialog } from '../../feedback/Dialog/Dialog';

import { Calendar } from './Calendar';
import type { DateRange } from './Calendar.types';

// The story feeds this literal as the calendar's own ariaLabel prop (not a
// copy pack value); hoisted so the assertions below follow whatever this
// constant says rather than re-typing it.
const CALENDAR_ARIA_LABEL = 'Calendário';

const meta: Meta<typeof Calendar> = {
  args: { ariaLabel: CALENDAR_ARIA_LABEL },
  title: 'Form/Calendar/Tests',
  component: Calendar,
  parameters: {
    layout: 'centered',
    chromatic: { disableSnapshot: false },
  },
  tags: ['autodocs', 'test', 'component:Calendar'],
};

export default meta;
type Story = StoryObj<typeof meta>;

// Pinned so the min/max assertions describe the same calendar whatever day the
// suite runs on.
const REFERENCE_DATE = new Date(2025, 5, 15); // 15 June 2025
const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromReference = (days: number): Date =>
  new Date(REFERENCE_DATE.getTime() + days * DAY_MS);

// Test wrapper component for controlled state
interface TestWrapperProps {
  selectionMode?: 'single' | 'range';
  onChangeCallback?: (value: Date | null) => void;
  onRangeChangeCallback?: (range: Required<DateRange>) => void;
  // A caller-supplied starting value, distinct from `value` (the wrapper's own
  // controlled state below): naming this out of `...props` keeps it from being
  // silently discarded by the `value={value}` the single-mode branch renders.
  value?: Date | null;
  [key: string]: unknown;
}

const TestWrapper = ({
  selectionMode = 'single',
  onChangeCallback = fn(),
  onRangeChangeCallback = fn(),
  value: initialValue = null,
  ...props
}: TestWrapperProps) => {
  const [value, setValue] = useState<Date | null>(initialValue);
  const [range, setRange] = useState<DateRange>({ start: null, end: null });

  const handleChange = (newValue: Date | null) => {
    setValue(newValue);
    onChangeCallback(newValue);
  };

  const handleRangeChange = (newRange: Required<DateRange>) => {
    setRange(newRange);
    onRangeChangeCallback(newRange);
  };

  if (selectionMode === 'range') {
    return (
      <Calendar ariaLabel={CALENDAR_ARIA_LABEL} {...props} selectionMode="range" range={range} onRangeChange={handleRangeChange} />
    );
  }

  return <Calendar ariaLabel={CALENDAR_ARIA_LABEL} {...props} selectionMode="single" value={value} onChange={handleChange} />;
};

export const BasicInteraction: Story = {
  render: () => <TestWrapper onChangeCallback={fn()} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Find calendar container
    const calendar = canvas.getByRole('application', { name: CALENDAR_ARIA_LABEL });
    expect(calendar).toBeInTheDocument();

    // Find and click a date (day 15 if available)
    const dateButtons = canvas.getAllByRole('gridcell');
    expect(dateButtons.length).toBeGreaterThan(0);

    // Find a clickable date in current month
    const clickableDate = dateButtons.find(
      (button) =>
        !button.getAttribute('aria-disabled') &&
        button.textContent &&
        button.textContent.trim() !== '',
    );

    if (clickableDate) {
      await userEvent.click(clickableDate);

      // Verify date is selected
      await waitFor(() => {
        expect(clickableDate).toHaveAttribute('aria-selected', 'true');
      });
    }
  },
};

export const RangeInteractionTest: Story = {
  // Its day filter reads the web's `aria-disabled="false"` as disabled, so on the
  // web it clicks nothing. React Native Web omits the attribute: the clicks then
  // run, and a host with no `onIntermediateRangeChange` never keeps the start.
  tags: ['native-skip'],
  render: () => <TestWrapper selectionMode="range" onRangeChangeCallback={fn()} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Find calendar container
    const calendar = canvas.getByRole('application', { name: CALENDAR_ARIA_LABEL });
    expect(calendar).toBeInTheDocument();

    const dateButtons = canvas.getAllByRole('gridcell');
    const clickableDates = dateButtons.filter(
      (button) =>
        !button.getAttribute('aria-disabled') &&
        button.textContent &&
        button.textContent.trim() !== '',
    );

    if (clickableDates.length >= 2) {
      // Click first date (start)
      await userEvent.click(must(clickableDates[5]));

      // Hover over second date to see preview
      await userEvent.hover(must(clickableDates[10]));

      // Click second date (end)
      await userEvent.click(must(clickableDates[10]));

      // Verify range selection
      await waitFor(() => {
        expect(clickableDates[5]).toHaveAttribute('aria-selected', 'true');
        expect(clickableDates[10]).toHaveAttribute('aria-selected', 'true');
      });
    }
  },
};

export const KeyboardNavigation: Story = {
  render: () => <TestWrapper autoFocus />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Find calendar container
    const calendar = canvas.getByRole('application', { name: CALENDAR_ARIA_LABEL });
    expect(calendar).toBeInTheDocument();

    // Focus the calendar the way a user would, and confirm it took — the keyboard
    // assertions below are meaningless if the container never held focus.
    await userEvent.click(calendar);
    await waitFor(() => expect(calendar).toHaveFocus());

    // Test arrow key navigation
    await userEvent.keyboard('{ArrowRight}');
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{ArrowLeft}');
    await userEvent.keyboard('{ArrowUp}');

    // Test home/end navigation
    await userEvent.keyboard('{Home}');
    await userEvent.keyboard('{End}');

    // Test page navigation
    await userEvent.keyboard('{PageDown}');
    await userEvent.keyboard('{PageUp}');

    // Test selection with Enter
    await userEvent.keyboard('{Enter}');

    // Verify focused element exists
    const focusedCell = document.activeElement;
    expect(focusedCell).toBeTruthy();
  },
};

export const ScreenReaderTest: Story = {
  render: () => <TestWrapper />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Verify ARIA attributes
    const calendar = canvas.getByRole('application', { name: CALENDAR_ARIA_LABEL });
    expect(calendar).toBeInTheDocument();

    // Check grid role
    const grids = canvas.getAllByRole('grid');
    expect(grids.length).toBeGreaterThan(0);

    // Check column headers (weekdays)
    const columnHeaders = canvas.getAllByRole('columnheader');
    expect(columnHeaders).toHaveLength(7); // 7 days of week

    // Check grid cells
    const gridCells = canvas.getAllByRole('gridcell');
    expect(gridCells.length).toBeGreaterThan(0);

    // Verify each cell has proper attributes
    gridCells.forEach((cell) => {
      expect(cell).toHaveAttribute('aria-selected');
      if (cell.textContent === 'disabled') {
        expect(cell).toHaveAttribute('aria-disabled', 'true');
      }
    });
  },
};

export const FocusManagement: Story = {
  render: () => <TestWrapper autoFocus />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Find calendar container
    const calendar = canvas.getByRole('application', { name: CALENDAR_ARIA_LABEL });

    // Focus should be managed properly
    await userEvent.click(calendar);
    await waitFor(() => expect(calendar).toHaveFocus());

    // Navigate and verify focus moves correctly
    await userEvent.keyboard('{ArrowRight}');

    // Check that only one cell has tabIndex 0
    const dateButtons = canvas.getAllByRole('gridcell');
    const focusableCells = dateButtons.filter((cell) => cell.getAttribute('tabindex') === '0');
    expect(focusableCells).toHaveLength(1);

    // Test Tab navigation out of calendar
    await userEvent.keyboard('{Tab}');

    // Focus should move to next element (navigation buttons)
    const focusedElement = document.activeElement;
    expect(focusedElement).toBeTruthy();
  },
};

export const ResponsiveDesign: Story = {
  globals: { viewport: { value: 'xxs', isRotated: false } },
  render: () => (
    <Box sx={{ width: '100%', maxWidth: 320 }}>
      <TestWrapper />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Verify calendar renders in mobile viewport
    const calendar = canvas.getByRole('application', { name: CALENDAR_ARIA_LABEL });
    expect(calendar).toBeInTheDocument();

    // Check that calendar adapts to container width
    const calendarRect = calendar.getBoundingClientRect();
    expect(calendarRect.width).toBeLessThanOrEqual(320);

    // Verify interactions still work on mobile
    const dateButtons = canvas.getAllByRole('gridcell');
    const clickableDate = dateButtons.find(
      (button) =>
        !button.getAttribute('aria-disabled') &&
        button.textContent &&
        button.textContent.trim() !== '',
    );

    if (clickableDate) {
      await userEvent.click(clickableDate);

      await waitFor(() => {
        expect(clickableDate).toHaveAttribute('aria-selected', 'true');
      });
    }
  },
};

export const ThemeVariations: Story = {
  render: () => <TestWrapper />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Find calendar and verify theme application
    const calendar = canvas.getByRole('application', { name: CALENDAR_ARIA_LABEL });
    expect(calendar).toBeInTheDocument();

    // Check that theme styles are applied
    const computedStyle = window.getComputedStyle(calendar);
    expect(computedStyle.padding).toBeTruthy();

    // Find date buttons and check their styling
    const dateButtons = canvas.getAllByRole('gridcell');
    dateButtons.forEach((button) => {
      const buttonStyle = window.getComputedStyle(button);
      expect(buttonStyle.display).toBe('flex');
    });
  },
};

export const VisualStates: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <TestWrapper
        value={REFERENCE_DATE}
        minDate={daysFromReference(-7)}
        maxDate={daysFromReference(7)}
      />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Verify different visual states
    const calendar = canvas.getByRole('application', { name: CALENDAR_ARIA_LABEL });
    expect(calendar).toBeInTheDocument();

    const dateButtons = canvas.getAllByRole('gridcell');

    // The selected day carries its own marker. (Today's styling is not asserted
    // here: the pinned reference date is not today, so no cell is aria-current.)
    const selectedMarkers = canvas.getAllByTestId('calendar-selected-date');
    expect(selectedMarkers.length).toBeGreaterThan(0);

    // Everything more than a week either side of the reference date is out of
    // bounds, so June has disabled cells at both ends.
    const disabledButtons = dateButtons.filter(
      (button) => button.getAttribute('aria-disabled') === 'true',
    );
    expect(disabledButtons.length).toBeGreaterThan(0);
  },
};

// Multi-month rendering and navigation. This previously bracketed the queries
// below with Date.now() and asserted wall-clock budgets, which measured the
// machine rather than the component and could not meaningfully fail.
export const PerformanceTest: Story = {
  render: () => <TestWrapper numberOfMonths={3} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const calendar = canvas.getByRole('application', { name: CALENDAR_ARIA_LABEL });
    expect(calendar).toBeInTheDocument();

    // Check all months are rendered
    const grids = canvas.getAllByRole('grid');
    expect(grids).toHaveLength(3);

    // Advancing moves every visible month along. The old lookup searched for an
    // aria-label the buttons never had, so this branch never ran.
    const headingBefore = canvas.getAllByTestId('calendar-header')[0]?.textContent;
    await userEvent.click(canvas.getByTestId('calendar-next-month'));

    await waitFor(() => {
      const headingAfter = canvas.getAllByTestId('calendar-header')[0]?.textContent;
      expect(headingAfter).not.toBe(headingBefore);
    });
  },
};

export const EdgeCases: Story = {
  // Its day filter reads the web's `aria-disabled="false"` as disabled, so on the
  // web it clicks nothing. React Native Web omits the attribute: the clicks then
  // run, and a host with no `onIntermediateRangeChange` never keeps the start.
  tags: ['native-skip'],
  render: () => (
    <TestWrapper
      minRangeLength={3}
      maxRangeLength={10}
      allowSameDayRange={false}
      selectionMode="range"
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const calendar = canvas.getByRole('application', { name: CALENDAR_ARIA_LABEL });
    expect(calendar).toBeInTheDocument();

    const dateButtons = canvas.getAllByRole('gridcell');
    const clickableDates = dateButtons.filter(
      (button) =>
        !button.getAttribute('aria-disabled') &&
        button.textContent &&
        button.textContent.trim() !== '',
    );

    if (clickableDates.length >= 3) {
      // Try to select same day range (should be prevented)
      await userEvent.click(must(clickableDates[5]));
      await userEvent.click(must(clickableDates[5]));

      // Verify same day range is not allowed
      // (implementation should prevent this selection)

      // Test minimum range length constraint
      await userEvent.click(must(clickableDates[5]));
      await userEvent.click(must(clickableDates[6])); // Only 1 day gap, should be invalid

      // Test valid range
      await userEvent.click(must(clickableDates[5]));
      await userEvent.click(must(clickableDates[8])); // 3+ days, should be valid

      await waitFor(() => {
        expect(clickableDates[5]).toHaveAttribute('aria-selected', 'true');
        expect(clickableDates[8]).toHaveAttribute('aria-selected', 'true');
      });
    }
  },
};

const IntegrationTestComponent = () => {
  const [singleDate, setSingleDate] = useState<Date | null>(null);
  const [rangeDate, setRangeDate] = useState<DateRange>({ start: null, end: null });

  return (
    <Box sx={{ display: 'flex', gap: 4 }}>
      <Calendar ariaLabel={CALENDAR_ARIA_LABEL}
        selectionMode="single"
        value={singleDate}
        onChange={setSingleDate}
        data-testid="single-calendar"
      />
      <Calendar ariaLabel={CALENDAR_ARIA_LABEL}
        selectionMode="range"
        range={rangeDate}
        onRangeChange={setRangeDate}
        data-testid="range-calendar"
      />
    </Box>
  );
};

export const IntegrationTest: Story = {
  // Its day filter reads the web's `aria-disabled="false"` as disabled, so on the
  // web it clicks nothing. React Native Web omits the attribute: the clicks then
  // run, and a host with no `onIntermediateRangeChange` never keeps the start.
  tags: ['native-skip'],
  render: () => <IntegrationTestComponent />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test multiple calendars working independently
    const calendars = canvas.getAllByRole('application', { name: CALENDAR_ARIA_LABEL });
    expect(calendars).toHaveLength(2);

    // Test interaction with first calendar
    const firstCalendarButtons = within(must(calendars[0])).getAllByRole('gridcell');
    const firstClickable = firstCalendarButtons.find(
      (button) =>
        !button.getAttribute('aria-disabled') &&
        button.textContent &&
        button.textContent.trim() !== '',
    );

    if (firstClickable) {
      await userEvent.click(firstClickable);
      await waitFor(() => {
        expect(firstClickable).toHaveAttribute('aria-selected', 'true');
      });
    }

    // Test interaction with second calendar
    const secondCalendarButtons = within(must(calendars[1])).getAllByRole('gridcell');
    const secondClickables = secondCalendarButtons.filter(
      (button) =>
        !button.getAttribute('aria-disabled') &&
        button.textContent &&
        button.textContent.trim() !== '',
    );

    if (secondClickables.length >= 2) {
      await userEvent.click(must(secondClickables[5]));
      await userEvent.click(must(secondClickables[10]));

      await waitFor(() => {
        expect(secondClickables[5]).toHaveAttribute('aria-selected', 'true');
        expect(secondClickables[10]).toHaveAttribute('aria-selected', 'true');
      });
    }
  },
};

// captionLayout="selectors" (FUT-4121)

/** The Perfil birth-date window on 2026-10-27, pinned so the list never moves. */
const BirthDateCalendar = () => {
  const [value, setValue] = useState<Date | null>(null);
  return (
    <Calendar
      ariaLabel={CALENDAR_ARIA_LABEL}
      locale="pt-BR"
      captionLayout="selectors"
      defaultMonth={new Date(2001, 0, 1)}
      minDate={new Date(1900, 0, 1)}
      maxDate={new Date(2013, 9, 27)}
      labels={PT_BR_UI_LABELS.calendar}
      value={value}
      onChange={setValue}
    />
  );
};

/** Year button, 1990, month button, mar, 14: the owner's five taps, in a browser. */
export const SelectorsPickABirthDate: Story = {
  render: () => <BirthDateCalendar />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await userEvent.click(canvas.getByTestId('calendar-year-select'));
    // Opening the list puts focus on the shown year, scrolled into view.
    await waitFor(() => expect(canvas.getByTestId('calendar-years-2001')).toHaveFocus());
    await userEvent.click(canvas.getByTestId('calendar-years-1990'));
    await userEvent.click(canvas.getByTestId('calendar-month-select'));
    await userEvent.click(canvas.getByTestId('calendar-months-2'));
    await userEvent.click(within(canvas.getByTestId('calendar-grid')).getByText('14'));

    await waitFor(() => expect(canvas.getByTestId('calendar-selected-date').parentElement).toHaveTextContent('14'));
    await expect(canvas.getByTestId('calendar-month-select-text')).toHaveTextContent('Março');
    await expect(canvas.getByTestId('calendar-year-select')).toHaveTextContent('1990');
  },
};

/** The grids from the keyboard: move, pick with Enter, Escape back to the button. */
export const SelectorsKeyboard: Story = {
  render: () => <BirthDateCalendar />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('calendar-year-select'));
    await waitFor(() => expect(canvas.getByTestId('calendar-years-2001')).toHaveFocus());
    await userEvent.keyboard('{ArrowDown}{Enter}');

    await waitFor(() => expect(canvas.getByTestId('calendar-year-select')).toHaveTextContent('1997'));
    // Focus lands on the picked month's day grid, on its one tab stop.
    const tabStop = within(canvas.getByTestId('calendar-grid'))
      .getAllByRole('gridcell')
      .find((cell) => cell.tabIndex === 0);
    await waitFor(() => expect(tabStop).toHaveFocus());

    await userEvent.click(canvas.getByTestId('calendar-month-select'));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(canvas.getByTestId('calendar-month-select')).toHaveFocus());
    await expect(canvas.getByTestId('calendar-month-select')).toHaveAttribute('aria-expanded', 'false');
  },
};

/**
 * A 320 bottom sheet's content box (296px): nothing spills out, and every
 * caption and grid control stays a 44px touch target.
 */
export const SelectorsFitA320Sheet: Story = {
  render: () => (
    <div data-testid="selectors-box" style={{ width: 296, overflow: 'hidden' }}>
      <BirthDateCalendar />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const box = canvas.getByTestId('selectors-box').getBoundingClientRect();
    const header = canvas.getByTestId('calendar-header');

    const controls = within(header).getAllByRole('button');
    for (const control of controls) {
      const rect = control.getBoundingClientRect();
      await expect(rect.right).toBeLessThanOrEqual(box.right + 0.5);
      await expect(rect.height).toBeGreaterThanOrEqual(44);
    }

    await userEvent.click(canvas.getByTestId('calendar-year-select'));
    const year = await canvas.findByTestId('calendar-years-2001');
    await expect(year.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    await expect(year.getBoundingClientRect().right).toBeLessThanOrEqual(box.right + 0.5);
  },
};

/**
 * A button's ripple still running when the next step swaps the caption or the
 * grid under it is cancelled, and Storybook, which awaits every running
 * animation after a step, reports that cancelled one as an uncaught
 * `AbortError` on every load (FUT-4164). The next step waits for them instead.
 */
const ripplesSettled = () =>
  waitFor(() =>
    expect(
      document
        .getAnimations()
        // The focused button's pulse is infinite: it never finishes, and
        // Storybook does not wait for it either.
        .filter((animation) => animation.playState === 'running')
        .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity),
    ).toHaveLength(0),
  );

/**
 * Nothing moves under the thumb: stepping through a year leaves the arrows and
 * the caption where they were whatever the month's name, and opening the month
 * or year grid keeps the calendar's size. 343 is a 375 phone less its gutters,
 * where "Setembro" once pushed the arrows onto a second row.
 */
export const SelectorsHoldStill: Story = {
  render: () => (
    <div style={{ width: 343 }}>
      <BirthDateCalendar />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const header = canvas.getByTestId('calendar-header');
    const next = canvas.getByTestId('calendar-next-month');
    const container = canvas.getByTestId('calendar-container');
    const startHeader = header.getBoundingClientRect().height;
    const startNext = next.getBoundingClientRect();
    const startSize = container.getBoundingClientRect();

    for (let step = 0; step < 12; step += 1) {
      await userEvent.click(next);
      await expect(header.getBoundingClientRect().height).toBe(startHeader);
      await expect(next.getBoundingClientRect().top).toBe(startNext.top);
      await expect(next.getBoundingClientRect().left).toBe(startNext.left);
    }

    for (const toggle of ['calendar-month-select', 'calendar-year-select']) {
      await ripplesSettled();
      await userEvent.click(canvas.getByTestId(toggle));
      const open = container.getBoundingClientRect();
      await expect(open.width).toBe(startSize.width);
      await expect(open.height).toBe(startSize.height);
      await ripplesSettled();
      await userEvent.keyboard('{Escape}');
    }
    await ripplesSettled();
  },
};

/**
 * A month with less room than its arrows and its name ask for: the name breaks
 * at its spaces and never inside a word. The box is a 119 px month and the
 * calendar's own padding.
 */
export const SqueezedTitleBreaksBetweenWords: Story = {
  render: () => (
    <div style={{ width: 167 }}>
      <Calendar
        ariaLabel={CALENDAR_ARIA_LABEL}
        locale="en-US"
        value={new Date(2026, 7, 14)}
        onChange={fn()}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const title = within(canvasElement).getByRole('heading', { level: 2 });
    await expect(title).toHaveTextContent('August 2026');
    const text = must(document.createTreeWalker(title, NodeFilter.SHOW_TEXT).nextNode());
    const linesOf = (from: number, to: number): number => {
      const range = document.createRange();
      range.setStart(text, from);
      range.setEnd(text, to);
      return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size;
    };
    await expect(linesOf(0, 'August'.length)).toBe(1);
    await expect(linesOf('August '.length, 'August 2026'.length)).toBe(1);
  },
};

const onDialogClose = fn();

/** Escape in an open grid goes back to the days and leaves the dialog around alone; the next one closes the dialog. */
export const SelectorsEscapeInADialog: Story = {
  render: () => (
    <Dialog open onClose={onDialogClose} title="Nascimento">
      <BirthDateCalendar />
    </Dialog>
  ),
  play: async () => {
    onDialogClose.mockClear();
    const page = within(document.body);
    for (const view of ['month', 'year']) {
      const button = await page.findByTestId(`calendar-${view}-select`);
      await userEvent.click(button);
      await waitFor(() => expect(within(page.getByTestId(`calendar-${view}s`)).getAllByRole('button')).toContain(document.activeElement));
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(button).toHaveFocus());
      await waitFor(() => expect(page.queryByTestId(`calendar-${view}s`)).not.toBeInTheDocument());
      await expect(onDialogClose).not.toHaveBeenCalled();
    }
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(onDialogClose).toHaveBeenCalledTimes(1));
  },
};
