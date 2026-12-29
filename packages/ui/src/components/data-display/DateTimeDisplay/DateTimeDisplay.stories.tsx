import type { Meta, StoryObj } from '@storybook/react-vite';

import { DateTimeDisplay } from './DateTimeDisplay';
import { Box } from '../../layout/Box';

/** No zone: read as the viewer's own time, so the story says the same everywhere. */
const AFTERNOON = '2026-03-14T15:45:00';

const meta: Meta<typeof DateTimeDisplay> = {
  title: 'Data Display/DateTimeDisplay',
  component: DateTimeDisplay,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: { date: AFTERNOON },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Midnight counts as a date with no time: only the date line is drawn. */
export const DateOnly: Story = { args: { date: '2026-03-14T00:00:00' } };

export const Sizes: Story = {
  render: () => (
    <Box direction="row" gap={3} align="center">
      {(['sm', 'md', 'lg'] as const).map((size) => (
        <DateTimeDisplay key={size} date={AFTERNOON} size={size} />
      ))}
    </Box>
  ),
};

export const LongDateAnd24Hours: Story = { args: { dateFormat: 'long', timeFormat: '24h' } };

/** A date that cannot be read draws a dash. */
export const NoDate: Story = { args: { date: '' } };
