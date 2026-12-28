import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import Typography from '@mui/material/Typography/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';

import { PT_BR_UI_LABELS } from '../../../pt-BR.labels';

import { Calendar } from './Calendar';
import type { DateRange } from './Calendar.types';

const meta: Meta<typeof Calendar> = {
  args: { ariaLabel: 'Calendário' },
  title: 'Form/Calendar',
  component: Calendar,
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component: 'A reusable calendar component that supports single date selection and date range selection with Airbnb-style hover preview, dual-month layout, and full keyboard/accessibility support.',
      },
    },
  },
  tags: ['autodocs'],
  argTypes: {
    selectionMode: {
      control: { type: 'select' },
      options: ['single', 'range'],
      description: 'Calendar selection mode',
    },
    numberOfMonths: {
      control: { type: 'number', min: 1, max: 3 },
      description: 'Number of months to display',
    },
    firstDayOfWeek: {
      control: { type: 'select' },
      options: [0, 1, 2, 3, 4, 5, 6],
      description: 'First day of week (0=Sunday, 1=Monday, etc.)',
    },
    locale: {
      control: { type: 'text' },
      description: 'Locale for date formatting',
    },
    showOutsideDays: {
      control: { type: 'boolean' },
      description: 'Show days from previous/next month',
    },
    showWeekNumbers: {
      control: { type: 'boolean' },
      description: 'Show week numbers',
    },
    allowSameDayRange: {
      control: { type: 'boolean' },
      description: 'Allow same day as start and end of range',
    },
    captionLayout: {
      control: { type: 'select' },
      options: ['arrows', 'selectors'],
      description: "'selectors' swaps the title for month and year buttons that open a month or year grid",
    },
    autoFocus: {
      control: { type: 'boolean' },
      description: 'Auto focus the calendar on mount',
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    selectionMode: 'single',
  },
};

const SingleDateControlledComponent = () => {
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'center' }}>
      <Typography variant="h6">
        Selected: {selectedDate ? selectedDate.toLocaleDateString() : 'None'}
      </Typography>
      <Calendar ariaLabel="Calendário"
        selectionMode="single"
        value={selectedDate}
        onChange={setSelectedDate}
      />
      <Button onClick={() => setSelectedDate(null)} variant="outlined">
        Clear
      </Button>
    </Box>
  );
};

export const SingleDateControlled: Story = {
  render: () => <SingleDateControlledComponent />,
};

const RangeSelectionComponent = () => {
  const [selectedRange, setSelectedRange] = useState<DateRange>({ start: null, end: null });
  
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'center' }}>
      <Typography variant="h6">
        Range: {selectedRange.start ? selectedRange.start.toLocaleDateString() : 'None'} - {selectedRange.end ? selectedRange.end.toLocaleDateString() : 'None'}
      </Typography>
      <Calendar ariaLabel="Calendário"
        selectionMode="range"
        range={selectedRange}
        onRangeChange={(range) => setSelectedRange(range)}
        // A controlled range calendar keeps the first click only if the host
        // stores it: without this the start was dropped and the second click
        // began a new range (FUT-4162).
        onIntermediateRangeChange={(partial) => setSelectedRange(partial)}
      />
      <Button onClick={() => setSelectedRange({ start: null, end: null })} variant="outlined">
        Clear
      </Button>
    </Box>
  );
};

export const RangeSelection: Story = {
  // Asserts the `range-start`, `in-range` and `range-end` class names, which only the web build emits.
  tags: ['native-skip'],
  render: () => <RangeSelectionComponent />,
  play: async ({ canvasElement }) => {
    // The range calendar shows two months, so the days are found inside the
    // first. 16-20: no leading or trailing outside days reach them, so each test
    // id names one cell there whatever month the story opens on.
    const canvas = within(canvasElement);
    const month = within(canvas.getByTestId('calendar-month-0'));
    await userEvent.click(month.getByTestId('calendar-date-16'));
    await userEvent.click(month.getByTestId('calendar-date-20'));

    await expect(month.getByTestId('calendar-date-16')).toHaveClass('range-start');
    await expect(month.getByTestId('calendar-date-20')).toHaveClass('range-end');
    await expect(month.getByTestId('calendar-date-18')).toHaveClass('in-range');
    await expect(canvas.getByRole('heading', { name: /^Range: / })).not.toHaveTextContent('None');

    // One band: every two neighbouring days of the range in a row touch.
    const days = [16, 17, 18, 19, 20].map((n) => month.getByTestId(`calendar-date-${n}`).getBoundingClientRect());
    for (let index = 1; index < days.length; index += 1) {
      const [left, right] = [days[index - 1], days[index]];
      if (left && right && left.top === right.top) await expect(right.left).toBeCloseTo(left.right, 1);
    }
  },
};

export const DualMonth: Story = {
  args: {
    selectionMode: 'range',
    numberOfMonths: 2,
  },
};

export const WithDisabledDates: Story = {
  args: {
    selectionMode: 'single',
    minDate: new Date(),
    maxDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days from now
    isDateDisabled: (date: Date) => date.getDay() === 0 || date.getDay() === 6, // Disable weekends
  },
};

export const RangeWithConstraints: Story = {
  args: {
    selectionMode: 'range',
    minRangeLength: 3,
    maxRangeLength: 14,
    allowSameDayRange: false,
  },
};

export const MondayFirstDay: Story = {
  args: {
    selectionMode: 'single',
    firstDayOfWeek: 1,
  },
};

export const LocaleGerman: Story = {
  args: {
    selectionMode: 'single',
    locale: 'de-DE',
    firstDayOfWeek: 1,
  },
};

export const WithoutOutsideDays: Story = {
  args: {
    selectionMode: 'single',
    showOutsideDays: false,
  },
};

export const KeyboardOnly: Story = {
  args: {
    selectionMode: 'single',
    autoFocus: true,
  },
  parameters: {
    docs: {
      description: {
        story: 'Use arrow keys to navigate, Enter/Space to select, Page Up/Down to change months.',
      },
    },
  },
};

export const CustomDayRenderer: Story = {
  args: {
    selectionMode: 'single',
    renderDay: ({ date, selected, today, disabled, inCurrentMonth }) => (
      <Box
        sx={{
          width: 40,
          height: 40,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: '50%',
          backgroundColor: selected ? 'error.main' : today ? 'warning.main' : 'transparent',
          color: selected || today ? 'white' : disabled ? 'text.disabled' : 'text.primary',
          opacity: inCurrentMonth ? 1 : 0.3,
          fontWeight: today ? 'bold' : 'normal',
          cursor: disabled ? 'not-allowed' : 'pointer',
          border: today ? '2px solid' : 'none',
          borderColor: today ? 'warning.dark' : 'transparent',
        }}
      >
        {date.getDate()}
      </Box>
    ),
  },
};

const WithFooterComponent = () => {
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  
  return (
    <Calendar ariaLabel="Calendário"
      selectionMode="single"
      value={selectedDate}
      onChange={setSelectedDate}
      renderFooter={
        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
          <Button onClick={() => setSelectedDate(null)} variant="outlined" size="small">
            Clear
          </Button>
          <Button onClick={() => setSelectedDate(new Date())} variant="contained" size="small">
            Today
          </Button>
        </Box>
      }
    />
  );
};

export const WithFooter: Story = {
  render: () => <WithFooterComponent />,
};

export const CustomHeader: Story = {
  args: {
    selectionMode: 'single',
    renderHeader: ({ month, year }) => (
      <Typography variant="h5" sx={{ color: 'primary.main', fontWeight: 'bold' }}>
        🗓️ {new Date(year, month).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
      </Typography>
    ),
  },
};

export const FixedRange: Story = {
  args: {
    selectionMode: 'range',
    fixedRange: true,
    minRangeLength: 7,
  },
  parameters: {
    docs: {
      description: {
        story: 'Fixed range mode - selecting start date automatically calculates end date based on minRangeLength.',
      },
    },
  },
};

export const TripleMonth: Story = {
  args: {
    selectionMode: 'range',
    numberOfMonths: 3,
  },
};

// Required story exports for validation
export const AllVariants: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Typography variant="h6">Single Date Selection</Typography>
      <Calendar ariaLabel="Calendário" selectionMode="single" />
      
      <Typography variant="h6">Range Selection</Typography>
      <Calendar ariaLabel="Calendário" selectionMode="range" />
      
      <Typography variant="h6">Dual Month</Typography>
      <Calendar ariaLabel="Calendário" selectionMode="range" numberOfMonths={2} />
    </Box>
  ),
};

export const AllSizes: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Typography variant="h6">Single Month</Typography>
      <Calendar ariaLabel="Calendário" numberOfMonths={1} />
      
      <Typography variant="h6">Dual Month</Typography>
      <Calendar ariaLabel="Calendário" numberOfMonths={2} />
      
      <Typography variant="h6">Triple Month</Typography>
      <Calendar ariaLabel="Calendário" numberOfMonths={3} />
    </Box>
  ),
};

export const AllStates: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Typography variant="h6">Default State</Typography>
      <Calendar ariaLabel="Calendário" />
      
      <Typography variant="h6">With Disabled Dates</Typography>
      <Calendar ariaLabel="Calendário"
        minDate={new Date()}
        isDateDisabled={(date) => date.getDay() === 0}
      />
      
      <Typography variant="h6">Without Outside Days</Typography>
      <Calendar ariaLabel="Calendário" showOutsideDays={false} />
    </Box>
  ),
};

const InteractiveStatesComponent = () => {
  const [singleValue, setSingleValue] = useState<Date | null>(null);
  const [rangeValue, setRangeValue] = useState<DateRange>({ start: null, end: null });
  
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Typography variant="h6">Interactive Single Selection</Typography>
      <Calendar ariaLabel="Calendário"
        selectionMode="single"
        value={singleValue}
        onChange={setSingleValue}
        autoFocus
      />
      
      <Typography variant="h6">Interactive Range Selection</Typography>
      <Calendar ariaLabel="Calendário"
        selectionMode="range"
        range={rangeValue}
        onRangeChange={setRangeValue}
      />
    </Box>
  );
};

export const InteractiveStates: Story = {
  render: () => <InteractiveStatesComponent />,
};

export const Responsive: Story = {
  globals: { viewport: { value: 'xxs', isRotated: false } },
  render: () => (
    <Box sx={{ width: '100%', maxWidth: 400 }}>
      <Calendar ariaLabel="Calendário" selectionMode="single" />
    </Box>
  ),
};
const BirthDateComponent = () => {
  const [birthDate, setBirthDate] = useState<Date | null>(null);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'center' }}>
      <Typography variant="h6">
        Selected: {birthDate ? birthDate.toLocaleDateString('pt-BR') : 'None'}
      </Typography>
      <Calendar
        ariaLabel="Data de nascimento"
        locale="pt-BR"
        captionLayout="selectors"
        defaultMonth={new Date(2001, 0, 1)}
        minDate={new Date(1900, 0, 1)}
        maxDate={new Date(2013, 9, 27)}
        labels={PT_BR_UI_LABELS.calendar}
        value={birthDate}
        onChange={setBirthDate}
      />
    </Box>
  );
};

/**
 * A date decades back (FUT-4121): the month and year buttons open a month or a
 * year grid, so 14/03/1990 is five taps from January 2001 instead of ~130
 * arrow taps. Opens on `defaultMonth` while nothing is chosen.
 */
export const MonthYearSelectors: Story = {
  render: () => <BirthDateComponent />,
  parameters: {
    docs: {
      description: {
        story: "`captionLayout=\"selectors\"` with `defaultMonth`, `minDate`/`maxDate` bounding the year list, and the pt-BR labels pack.",
      },
    },
  },
};
