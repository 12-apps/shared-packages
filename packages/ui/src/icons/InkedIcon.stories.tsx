import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { Icon } from './Icon';
import { InkedIcon } from './InkedIcon';
import { Box } from '../components/layout/Box/Box';
import { COLOR_VALUES } from '../tokens/vocabulary';

const meta: Meta<typeof InkedIcon> = {
  title: 'Utility/InkedIcon',
  component: InkedIcon,
  parameters: {
    layout: 'padded',
    docs: { description: { component: 'The colour of an icon a component is handed as a node: any icon inside that states none takes it.' } },
  },
  tags: ['autodocs', 'component:InkedIcon'],
  argTypes: {
    color: { control: { type: 'select' }, options: [...COLOR_VALUES], description: 'The house colour the icon takes' },
    disabled: { control: 'boolean', description: 'The disabled ink in place of the colour' },
    ink: { control: { type: 'select' }, options: ['main', 'onWash', 'onFill', 'onWhite'], description: 'Which step of the colour, as Icon ink' },
    size: { control: 'text', description: 'The size the icon is held at, px(N)' },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { color: 'success', disabled: false, children: <Icon name="Info" /> },
};

export const Colors: Story = {
  render: () => (
    <Box direction="row" gap={2}>
      {COLOR_VALUES.map((color) => (
        <InkedIcon key={color} color={color}>
          <Icon name="Info" />
        </InkedIcon>
      ))}
      <InkedIcon color="primary" disabled>
        <Icon name="Info" />
      </InkedIcon>
    </Box>
  ),
};

/** On a control filled with the role, each icon held at one size whatever size it came with. */
export const OnAFill: Story = {
  render: () => (
    <Box direction="row" gap={2} bg="success" p={2}>
      <InkedIcon color="success" ink="onFill" size="px(22)">
        <Icon name="Info" />
      </InkedIcon>
      <InkedIcon color="success" ink="onFill" size="px(22)">
        <Icon name="Info" size="xl" />
      </InkedIcon>
    </Box>
  ),
};
