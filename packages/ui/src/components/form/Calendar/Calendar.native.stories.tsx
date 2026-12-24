import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { View } from 'react-native';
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

/** A host's day as wide as the built-in face takes no more room than its column: at 320 a centred month still fits. */
export const HostDaysKeepTheMonthInside: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <View testID="around" style={{ width: 320, alignItems: 'center' }}>
      <Calendar
        ariaLabel="Calendário"
        value={new Date(2026, 8, 14)}
        onChange={fn()}
        renderDay={({ date }) => (
          <View testID={`host-${date.getMonth() + 1}-${date.getDate()}`} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
            <Text>{date.getDate()}</Text>
          </View>
        )}
      />
    </View>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const box = (id: string) => canvas.getByTestId(id).getBoundingClientRect();
    await expect(box('calendar-container').width).toBeLessThanOrEqual(320);
    await expect(box('calendar-container').left).toBeGreaterThanOrEqual(box('around').left);
    // 13 September 2026 is a Sunday: each day of its week stands in the middle of its own column.
    for (const column of [0, 3, 6]) {
      const [day, name] = [box(`host-9-${13 + column}`), box(`calendar-weekday-${column}`)];
      await expect(Math.abs(day.left + day.width / 2 - (name.left + name.width / 2))).toBeLessThan(1);
      await expect(day.width).toBe(40);
    }
  },
};
