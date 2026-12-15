import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { RowButton } from './RowButton';
import { Text } from '../../typography/Text';
import { Box } from '../Box';

const meta: Meta<typeof RowButton> = {
  title: 'Layout/RowButton',
  component: RowButton,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const InAList: Story = {
  render: () => (
    <Box width={360}>
      {['Kitchen printer', 'Bar printer'].map((name, index) => (
        <RowButton
          key={name}
          aria-label={`Open ${name}`}
          onClick={fn()}
          direction="row"
          align="center"
          gap={1.25}
          py={1.25}
          bordered={index === 0 ? undefined : 'top'}
        >
          <Box grow={1} minWidth={0}>
            <Text weight="semibold">{name}</Text>
            <Text size="sm" color="secondary">Connected 2 minutes ago</Text>
          </Box>
        </RowButton>
      ))}
    </Box>
  ),
};
