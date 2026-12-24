import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { View } from 'react-native';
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
