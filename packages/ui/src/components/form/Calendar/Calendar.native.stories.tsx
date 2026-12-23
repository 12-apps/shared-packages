import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, fn, within } from 'storybook/test';

import { Calendar } from './Calendar.native';
import { Text } from '../../typography/Text/Text.native';

/** What the native calendar does in a browser and the web's does not. */
const meta: Meta<typeof Calendar> = {
  title: 'Form/Calendar/Native',
  component: Calendar,
  parameters: { layout: 'padded' },
  tags: ['test', 'component:Calendar'],
};

export default meta;
type Story = StoryObj;

/** A host's own header on one line is cut short between the arrows: it never pushes the next month's out of the month. */
export const TruncatedHostHeaderKeepsTheArrows: Story = {
  render: () => (
    <Calendar
      ariaLabel="Calendário"
      value={new Date(2026, 8, 14)}
      onChange={fn()}
      renderHeader={() => <Text truncate>Escala da equipe da cozinha em setembro de 2026</Text>}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const month = canvas.getByTestId('calendar-month-0').getBoundingClientRect();
    const previous = canvas.getByTestId('calendar-prev-month').getBoundingClientRect();
    const next = canvas.getByTestId('calendar-next-month').getBoundingClientRect();
    const heading = canvas.getByRole('heading', { level: 2 }).getBoundingClientRect();
    await expect(previous.left).toBeGreaterThanOrEqual(month.left - 1);
    await expect(next.right).toBeLessThanOrEqual(month.right + 1);
    await expect(heading.right).toBeLessThanOrEqual(next.left + 1);
  },
};
