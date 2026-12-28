import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, waitFor, within } from 'storybook/test';

import { CardGrid } from './CardGrid.native';
import { EN_US_SETTING_CARD_COPY, EN_US_SETTING_SWITCH_COPY } from '../../../en-US';
import { StoryGround } from '../SettingCard/__tests__/story-ground.native';
import { SettingCard } from '../SettingCard/SettingCard.native';
import { SettingToggle } from '../SettingCard/SettingToggle.native';
import { Text } from '../../typography/Text/Text.native';

/** One child of the grid that draws three cards. */
function StoreSettings(): React.JSX.Element {
  const [printing, setPrinting] = React.useState(true);
  return (
    <>
      <SettingCard title="Store name" summary="Corner Bakery" copy={EN_US_SETTING_CARD_COPY} onSave={() => undefined} testID="name">
        <Text>Corner Bakery</Text>
      </SettingCard>
      <SettingCard title="Opening hours" summary="Every day, 7 am to 7 pm" copy={EN_US_SETTING_CARD_COPY} onSave={() => undefined} testID="hours">
        <Text>Every day, 7 am to 7 pm</Text>
      </SettingCard>
      <SettingToggle title="Print orders" checked={printing} onChange={setPrinting} copy={EN_US_SETTING_SWITCH_COPY} testID="print" />
    </>
  );
}

const meta: Meta<typeof CardGrid> = {
  title: 'Layout/CardGrid/Native',
  component: CardGrid,
  args: { cardWidth: 260, variant: 'fluid', gridTestId: 'grid', children: <StoreSettings /> },
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <StoryGround>
        <Story />
      </StoryGround>
    ),
  ],
  tags: ['test', 'component:CardGrid'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Each card of a component that draws several has a column of its own, a gap apart. */
export const CardsOfOneComponent: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [name, hours] = [canvas.getByTestId('name'), canvas.getByTestId('hours')];
    const grid = canvas.getByTestId('grid');
    await waitFor(() => {
      const [first, second] = [name.getBoundingClientRect(), hours.getBoundingClientRect()];
      const sideBySide = grid.getBoundingClientRect().width >= 2 * 260 + 16;
      void expect(second.width).toBeCloseTo(first.width, 1);
      void expect(sideBySide ? second.left - first.right : second.top - first.bottom).toBeCloseTo(16, 1);
    });
  },
};
