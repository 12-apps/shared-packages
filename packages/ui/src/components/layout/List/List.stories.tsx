import type { Meta, StoryObj } from '@storybook/react-vite';

import { List } from './List';
import { Text } from '../../typography/Text/Text';

const meta: Meta<typeof List> = {
  title: 'Layout/List',
  component: List,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'component:List'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const ROWS = [
  'The printer is offline.',
  'The scale has not sent a weight since this morning, so the counter is typing every weight by hand until somebody plugs it in again.',
  'Two screens wait for a name.',
];

const rows = ROWS.map((row) => (
  <List.Item key={row}>
    <Text>{row}</Text>
  </List.Item>
));

export const Plain: Story = {
  args: { gap: 0.5, children: rows },
};

/** `bullets`: a disc in a 20px indent; a sentence that wraps stays clear of it. */
export const Bullets: Story = {
  args: { gap: 0.5, bullets: true, children: rows },
};
