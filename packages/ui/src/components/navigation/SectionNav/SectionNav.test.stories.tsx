import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { EN_US_SECTION_NAV_COPY } from '../../../en-US.navigation';

import { SectionNav } from './SectionNav';
import { ACTIONS, ACTIONS_IN_EVERY_STATE, BarFrame, LONG_PLACES, LONG_PRIMARY, PAY_ALL } from './__stories__/bar-fixtures';
import { DESTINATIONS, MORE, PRIMARY, PhoneFrame, RailFrame } from './__stories__/fixtures';

const meta: Meta<typeof SectionNav> = {
  title: 'Navigation/SectionNav/Tests',
  component: SectionNav,
  args: {
    layout: 'bar',
    label: 'Operations',
    destinations: DESTINATIONS,
    primary: PRIMARY,
    more: MORE,
    copy: EN_US_SECTION_NAV_COPY,
  },
  parameters: {
    layout: 'centered',
    chromatic: { disableSnapshot: false },
    docs: { description: { component: 'Interaction tests for SectionNav: slot order, the primary sheet, the more sheet, the rail.' } },
  },
  tags: ['autodocs', 'test', 'component:SectionNav'],
};

export default meta;
export type Story = StoryObj<typeof meta>;

export const PrimarySitsInTheMiddle: Story = {
  // It counts the `more` slot, which the native bar does not have; `ActInTheMiddle` runs there.
  tags: ['native-skip'],
  name: 'Bar: the raised action sits between the second and third slots',
  render: (args) => (
    <PhoneFrame>
      <SectionNav {...args} />
    </PhoneFrame>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nav = canvas.getByRole('navigation', { name: 'Operations' });
    const ids = Array.from(nav.querySelectorAll('[data-testid]'))
      .map((node) => node.getAttribute('data-testid') ?? '')
      .filter((id) => /^section-nav-(dest-[a-z]+|primary|more)$/.test(id));
    await expect(ids).toEqual([
      'section-nav-dest-floor',
      'section-nav-dest-board',
      'section-nav-primary',
      'section-nav-dest-serve',
      'section-nav-more',
    ]);
  },
};

export const PrimaryOpensAndCloses: Story = {
  // A primary that opens a sheet is the web's alone.
  tags: ['native-skip'],
  name: 'Bar: the raised action opens its sheet and closes it again',
  render: (args) => (
    <PhoneFrame>
      <SectionNav {...args} />
    </PhoneFrame>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const button = canvas.getByTestId('section-nav-primary');
    await userEvent.click(button);
    await waitFor(() => expect(body.getByText('Create now')).toBeVisible());
    await expect(button).toHaveAttribute('aria-label', 'Close');
    await userEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute('aria-expanded', 'false'));
  },
};

export const MoreRollsUpItsCounts: Story = {
  // The `more` slot and its sheet are the web's alone.
  tags: ['native-skip'],
  name: 'Bar: more carries its entries’ counts and lists them in its sheet',
  render: (args) => (
    <PhoneFrame>
      <SectionNav {...args} />
    </PhoneFrame>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const more = canvas.getByTestId('section-nav-more');
    await expect(within(more).getByLabelText('1 pending')).toBeInTheDocument();
    await userEvent.click(more);
    await waitFor(() => expect(body.getByTestId('section-nav-more-sheet-entry-queue')).toBeVisible());
  },
};

export const RailListsEverything: Story = {
  // The rail is the web's alone.
  tags: ['native-skip'],
  name: 'Rail: the way back, the destinations and More are listed; Create opens from one button',
  args: { layout: 'rail', back: { label: 'Back', href: '#home' }, heading: 'Operations' },
  render: (args) => (
    <RailFrame>
      <SectionNav {...args} />
    </RailFrame>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('section-nav-back')).toBeVisible();
    await expect(canvas.getByTestId('section-nav-dest-board')).toHaveAttribute('aria-current', 'page');
    await expect(canvas.getByTestId('section-nav-more-entry-queue')).toBeVisible();
    // The create menu is one button until it is opened (FUT-3015).
    await expect(canvas.getByTestId('section-nav-primary')).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(canvas.getByTestId('section-nav-primary'));
    const body = within(canvasElement.ownerDocument.body);
    await waitFor(() => expect(body.getByTestId('section-nav-primary-entry-pause')).toBeVisible());
  },
};

const pressed = fn();
/** The same slots, each reporting its own press by id. */
const reporting = (slots: typeof ACTIONS): typeof ACTIONS =>
  slots.map((slot) => ({ ...slot, onSelect: () => pressed(slot.id) }));

export const ActInTheMiddle: Story = {
  name: 'Bar of verbs: the raised act sits in the middle and runs on tap',
  args: {
    destinations: reporting(ACTIONS),
    primary: { ...PAY_ALL, onSelect: () => pressed('primary') },
    more: undefined,
  },
  render: (args) => (
    <BarFrame width={360} height={320}>
      <SectionNav {...args} />
    </BarFrame>
  ),
  play: async ({ canvasElement }) => {
    pressed.mockClear();
    const nav = await within(canvasElement).findByRole('navigation', { name: 'Operations' });
    const names = within(nav)
      .getAllByRole('button')
      .map((button) => button.getAttribute('data-testid'));
    await expect(names).toEqual(['section-nav-dest-split', 'section-nav-primary', 'section-nav-dest-equal', 'section-nav-dest-person']);
    await userEvent.click(within(nav).getByRole('button', { name: 'Pay all' }));
    await expect(pressed).toHaveBeenLastCalledWith('primary');
    await expect(within(nav).getByTestId('section-nav-dest-equal')).toHaveAttribute('aria-pressed', 'true');
  },
};

export const OnlyLiveSlotsAct: Story = {
  name: 'Bar of verbs: a dimmed slot still answers a tap, one in flight does not',
  args: { destinations: reporting(ACTIONS_IN_EVERY_STATE), primary: undefined, more: undefined },
  render: (args) => (
    <BarFrame width={360} height={320}>
      <SectionNav {...args} />
    </BarFrame>
  ),
  play: async ({ canvasElement }) => {
    pressed.mockClear();
    const canvas = within(canvasElement);
    const busy = await canvas.findByTestId('section-nav-dest-busy');
    await expect(busy).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(busy);
    await expect(canvas.getByTestId('section-nav-dest-off')).toBeDisabled();
    await expect(pressed).not.toHaveBeenCalled();
    await userEvent.click(canvas.getByTestId('section-nav-dest-why'));
    await expect(pressed.mock.calls).toEqual([['why']]);
  },
};

export const LongLabelsStayInTheirSlots: Story = {
  name: 'Bar: five long labels at 320px stay in their own slots, one line each, and the last count in the bar',
  args: { destinations: LONG_PLACES, primary: LONG_PRIMARY, more: undefined },
  // The frame is the whole 320px window, with none of the canvas's padding.
  parameters: { layout: 'fullscreen' },
  render: (args) => (
    <BarFrame width={320} height={320}>
      <SectionNav {...args} />
    </BarFrame>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const { id, label } of LONG_PLACES) {
      const slot = await canvas.findByTestId(`section-nav-dest-${id}`);
      const room = slot.getBoundingClientRect();
      const words = within(slot).getByText(label).getBoundingClientRect();
      await expect(room.width).toBeGreaterThanOrEqual(44);
      await expect(room.height).toBeGreaterThanOrEqual(44);
      await expect(words.left).toBeGreaterThanOrEqual(room.left);
      await expect(words.right).toBeLessThanOrEqual(room.right);
      await expect(words.height).toBeLessThan(20);
    }
    // The count is whole inside the bar: the caption gave way, and the bar does not run past its frame.
    const bar = canvas.getByTestId('section-nav');
    const count = canvas.getByTestId('section-nav-dest-close-badge-content-wrapper');
    await expect(count).toHaveTextContent('99+');
    await expect(count.getBoundingClientRect().right).toBeLessThanOrEqual(bar.getBoundingClientRect().right);
    await expect(canvas.getByTestId('section-nav-dest-close').getBoundingClientRect().right).toBeLessThanOrEqual(bar.getBoundingClientRect().right + 0.5);
    // The raised button is a circle (on native, the disc inside its column).
    const raised = canvas.queryByTestId('section-nav-primary-disc') ?? canvas.getByTestId('section-nav-primary');
    const { width, height } = raised.getBoundingClientRect();
    await expect([Math.round(width), Math.round(height)]).toEqual([52, 52]);
  },
};
