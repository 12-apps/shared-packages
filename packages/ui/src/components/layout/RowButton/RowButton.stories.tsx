import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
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

/** `pressed` and `plain`: cards that toggle and keep their own radius and ground, ringed 2px when on and 3px under the keyboard. */
export const ToggleCards: Story = {
  render: () => <ToggleCardsDemo />,
};

function ToggleCardsDemo() {
  const [on, setOn] = React.useState<string[]>(['Pizza']);
  const toggle = (name: string) => setOn((list) => (list.includes(name) ? list.filter((n) => n !== name) : [...list, name]));
  return (
    <Box direction="row" gap={2}>
      {['Pizza', 'Salada', 'Suco'].map((name) => (
        <RowButton
          key={name}
          aria-label={name}
          pressed={on.includes(name)}
          plain
          onClick={() => toggle(name)}
          bg="paper"
          bordered
          radius={14}
          p={2}
          width={140}
          outline={on.includes(name) ? { width: 2 } : undefined}
          focusRing={{ width: 3 }}
          dataTestId={`card-${name}`}
        >
          <Text weight="bold">{name}</Text>
        </RowButton>
      ))}
    </Box>
  );
}

