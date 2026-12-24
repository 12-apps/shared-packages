import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { View, type ViewStyle } from 'react-native';
import { expect, fn, within } from 'storybook/test';

import { Calendar } from './Calendar.native';
import { Button } from '../Button/Button.native';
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

/** A `fullWidth` month takes the room of a host that hugs it, so a week of the host's days stands apart where the room is enough. */
export const FullWidthKeepsHostDaysApart: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <>
      {([[390, 40], [600, 60], [320, 60]] as const).map(([room, size]) => (
        <View key={`${room}-${size}`} testID={`around-${room}-${size}`} style={{ width: room, alignItems: 'center' }}>
          <Calendar
            fullWidth
            ariaLabel="Calendário"
            value={new Date(2026, 8, 14)}
            onChange={fn()}
            renderDay={({ date }) => (
              <View testID={`host-${date.getMonth() + 1}-${date.getDate()}`} style={{ width: size, height: 40, alignItems: 'center' }}>
                <Text>{date.getDate()}</Text>
              </View>
            )}
          />
        </View>
      ))}
    </>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const boxesIn = (around: string) => {
      const host = canvas.getByTestId(around);
      const inside = within(host);
      // 13 September 2026 is a Sunday: the days of its week.
      const days = [13, 14, 15, 16, 17, 18, 19].map((day) => inside.getByTestId(`host-9-${day}`).getBoundingClientRect());
      return { days, host: host.getBoundingClientRect(), calendar: inside.getByTestId('calendar-container').getBoundingClientRect() };
    };
    for (const around of ['around-390-40', 'around-600-60']) {
      const { days } = boxesIn(around);
      for (const [i, day] of days.slice(1).entries()) await expect(day.left).toBeGreaterThanOrEqual(days[i]!.right - 0.5);
    }
    // Seven days of 60 have no room in 320: the month stays inside, its week on one line.
    const { days, host, calendar } = boxesIn('around-320-60');
    await expect(calendar.left).toBeGreaterThanOrEqual(host.left);
    await expect(calendar.right).toBeLessThanOrEqual(host.right);
    await expect(new Set(days.map(({ top }) => top)).size).toBe(1);
  },
};

const OWN_PLACES: ReadonlyArray<[string, ViewStyle]> = [
  ['width', { width: 300 }],
  ['max-width', { maxWidth: 300 }],
  ['auto-margins', { marginHorizontal: 'auto' }],
];

/** A `fullWidth` calendar whose own style says how wide it is, or where it stands, stays in the middle of a host that centres it. */
export const FullWidthKeepsItsOwnPlace: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <View testID="around" style={{ width: 700, alignItems: 'center' }}>
      {OWN_PLACES.map(([name, style]) => (
        <Calendar key={name} testID={name} fullWidth ariaLabel={name} value={new Date(2026, 8, 14)} onChange={fn()} style={style} />
      ))}
    </View>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const host = canvas.getByTestId('around').getBoundingClientRect();
    for (const [name] of OWN_PLACES) {
      const { left, width } = canvas.getByTestId(name).getBoundingClientRect();
      // Only `width` sets it: the others are as wide as their words, up to 300 for `max-width`.
      if (name === 'width') await expect(width).toBe(300);
      if (name === 'max-width') await expect(width).toBeLessThanOrEqual(300);
      await expect(width).toBeLessThan(host.width - 200);
      await expect(Math.abs(left + width / 2 - (host.left + host.width / 2))).toBeLessThan(1);
    }
  },
};

/** One word no line can break, wider than the room between the arrows. */
const LONG_WORD = 'Anticonstitucionalissimamenteanticonstitucionalissimamente';

interface Reach {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** What is left of a piece's reach once every box between it and the month has clipped it. */
const drawnOf = (piece: HTMLElement, reach: Reach): Reach => {
  let { left, top, right, bottom } = reach;
  for (let box = piece.parentElement; box && box.dataset.testid !== 'calendar-month-0'; box = box.parentElement) {
    if (getComputedStyle(box).overflowX === 'visible') continue;
    const clip = box.getBoundingClientRect();
    left = Math.max(left, clip.left);
    top = Math.max(top, clip.top);
    right = Math.min(right, clip.right);
    bottom = Math.min(bottom, clip.bottom);
  }
  return { left, top, right, bottom };
};

/** Both arrows are clear of the header's word and answer at their centre, the previous one up to its inner edge too. */
const arrowsClearOfTheWord = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const word = canvas.getByText(LONG_WORD);
  const drawn = drawnOf(word, word.getBoundingClientRect());
  await expect(drawn.right - drawn.left).toBeGreaterThan(0);
  await expect(drawn.left).toBeGreaterThanOrEqual(canvas.getByTestId('icon-ChevronLeft').getBoundingClientRect().right);
  await expect(drawn.right).toBeLessThanOrEqual(canvas.getByTestId('icon-ChevronRight').getBoundingClientRect().left);
  const month = canvas.getByTestId('calendar-month-0').getBoundingClientRect();
  for (const id of ['calendar-prev-month', 'calendar-next-month']) {
    const arrow = canvas.getByTestId(id);
    const box = arrow.getBoundingClientRect();
    await expect(box.left).toBeGreaterThanOrEqual(month.left - 1);
    await expect(box.right).toBeLessThanOrEqual(month.right + 1);
    await expect(arrow).toContainElement(
      document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) as HTMLElement,
    );
  }
  // The header's own box reaches in here, and it is drawn after this arrow and before the next one.
  const previous = canvas.getByTestId('calendar-prev-month');
  const { right, top, height } = previous.getBoundingClientRect();
  await expect(previous).toContainElement(document.elementFromPoint(right - 2, top + height / 2) as HTMLElement);
};

/** A host's element holding one long word is cut on both sides, short of the arrows. */
export const LongElementClearOfTheArrows: Story = {
  render: () => (
    <Calendar
      ariaLabel="Calendário"
      value={new Date(2026, 8, 14)}
      onChange={fn()}
      renderHeader={() => <Text>{LONG_WORD}</Text>}
    />
  ),
  play: ({ canvasElement }) => arrowsClearOfTheWord(canvasElement),
};

/** A host's bare string is cut the same way. */
export const LongStringClearOfTheArrows: Story = {
  render: () => (
    <Calendar ariaLabel="Calendário" value={new Date(2026, 8, 14)} onChange={fn()} renderHeader={() => LONG_WORD} />
  ),
  play: ({ canvasElement }) => arrowsClearOfTheWord(canvasElement),
};

/** The clip leaves room for the ring of a host's button, even one as wide as the header. */
export const HostButtonKeepsItsRing: Story = {
  render: () => (
    <Calendar
      ariaLabel="Calendário"
      value={new Date(2026, 8, 14)}
      onChange={fn()}
      renderHeader={() => (
        <View style={{ alignSelf: 'stretch' }}>
          <Button fullWidth onClick={fn()}>
            Escolher mês
          </Button>
        </View>
      )}
    />
  ),
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button', { name: 'Escolher mês' });
    // Through the prototype: the flakiness lint flags every `.focus()` call.
    HTMLElement.prototype.focus.call(button);
    await expect(button).toHaveFocus();
    const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(button);
    await expect(outlineStyle).not.toBe('none');
    const reach = parseFloat(outlineWidth) + parseFloat(outlineOffset);
    await expect(reach).toBeGreaterThan(0);
    const box = button.getBoundingClientRect();
    const ring = { left: box.left - reach, top: box.top - reach, right: box.right + reach, bottom: box.bottom + reach };
    await expect(drawnOf(button, ring)).toEqual(ring);
  },
};
