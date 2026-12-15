import type { Meta, StoryObj } from '@storybook/react-vite';

import { StatusMark } from './StatusMark';
import { Box } from '../../layout/Box';
import { Text } from '../../typography/Text';

const meta: Meta<typeof StatusMark> = {
  title: 'Data Display/StatusMark',
  component: StatusMark,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: { tone: 'success', glyph: '✓', label: 'Done' },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** A checklist: done, missing, optional. */
export const Checklist: Story = {
  render: () => (
    <Box gap={1.5}>
      <Box direction="row" gap={1.25} align="center">
        <StatusMark tone="success" glyph="✓" label="Done" />
        <Text>The store code is set</Text>
      </Box>
      <Box direction="row" gap={1.25} align="center">
        <StatusMark tone="error" glyph="!" label="Missing" />
        <Text>The exit PIN is missing</Text>
      </Box>
      <Box direction="row" gap={1.25} align="center">
        <StatusMark tone="neutral" glyph="–" label="Optional" />
        <Text>A printer is optional</Text>
      </Box>
    </Box>
  ),
};

/** Without a glyph: a dot in the tone's ink, decoration beside a state said in words. */
export const Dots: Story = {
  render: () => (
    <Box direction="row" gap={2} align="center">
      {(['success', 'warning', 'error', 'info', 'neutral'] as const).map((tone) => (
        <Box key={tone} direction="row" gap={0.5} align="center">
          <StatusMark tone={tone} />
          <Text size="sm">{tone}</Text>
        </Box>
      ))}
    </Box>
  ),
};
