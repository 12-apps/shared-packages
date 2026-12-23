import type { Meta, StoryObj } from '@storybook/react-vite';
import type { JSX } from 'react';
import { expect, within } from 'storybook/test';

import { Box } from '../../../layout/Box';
import { Text } from '../../../typography/Text';
import { HtmlFrame } from '../HtmlFrame';

const HTML = '<!doctype html><html lang="en"><body><h1>Hello</h1><p>Your order is on its way.</p></body></html>';
const LONG_TEXT =
  'The preview on the left is the mail as it arrives. This paragraph explains it, and is long enough to wrap onto several lines beside it. '.repeat(3);

/** Only a browser lays a frame out, so its drawn width is asked here. WEB ONLY, as HtmlFrame.stories.tsx says. */
const meta: Meta<typeof HtmlFrame> = {
  title: 'Media/HtmlFrame/Tests',
  component: HtmlFrame,
  parameters: { layout: 'fullscreen' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

function BesideText({ room }: { room: number }): JSX.Element {
  return (
    <Box width={room} testID="room">
      <Box direction="row" gap={2}>
        <Box>
          <HtmlFrame html={HTML} title="Welcome" width={320} height={140} />
        </Box>
        <Text>{LONG_TEXT}</Text>
      </Box>
    </Box>
  );
}

const drawn = (canvasElement: HTMLElement, testId: string): number =>
  Math.round(within(canvasElement).getByTestId(testId).getBoundingClientRect().width);

/** A `Box` around the frame alone takes its width from it, so the text beside it must not squeeze both. */
const keepsItsWidthIn = (room: number): Story => ({
  render: () => <BesideText room={room} />,
  play: async ({ canvasElement }) => {
    await expect(drawn(canvasElement, 'room')).toBe(room);
    await expect(drawn(canvasElement, 'html-frame')).toBe(320);
  },
});

export const KeepsItsWidthBesideTextIn390: Story = keepsItsWidthIn(390);
export const KeepsItsWidthBesideTextIn800: Story = keepsItsWidthIn(800);
export const KeepsItsWidthBesideTextIn1280: Story = keepsItsWidthIn(1280);

/** Asked to, it is no wider than a parent narrower than its width. */
export const ShrinksToItsParentWhenAsked: Story = {
  render: () => (
    <Box width={280}>
      <HtmlFrame html={HTML} title="Welcome" width="px(390)" maxWidth="100%" height={140} />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    await expect(drawn(canvasElement, 'html-frame')).toBe(280);
  },
};
