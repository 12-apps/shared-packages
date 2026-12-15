import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { StatusMark } from './StatusMark';
import { Box } from '../../layout/Box';

const meta: Meta<typeof StatusMark> = {
  title: 'Data Display/StatusMark/Tests',
  component: StatusMark,
  parameters: { layout: 'centered' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const box = (el: HTMLElement) => el.getBoundingClientRect();

/** A mark with a label is an image of that name, drawn 22px round, its glyph inside. */
export const NamedMarkIsAnImage: Story = {
  render: () => <StatusMark tone="success" glyph="✓" label="Done" dataTestId="mark" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const mark = canvas.getByRole('img', { name: 'Done' });
    await expect(mark).toHaveAttribute('data-testid', 'mark');
    await expect(mark).toHaveTextContent('✓');
    await expect(Math.round(box(mark).width)).toBe(22);
    await expect(Math.round(box(mark).height)).toBe(22);
  },
};

/** Without a label the mark is decoration; without a glyph it is an 8px dot. */
export const DotIsDecoration: Story = {
  render: () => (
    <Box direction="row" gap={1}>
      <StatusMark tone="warning" dataTestId="dot" />
      <StatusMark tone="neutral" glyph="–" dataTestId="quiet" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dot = canvas.getByTestId('dot');
    await expect(dot).toHaveAttribute('aria-hidden', 'true');
    await expect(dot).toBeEmptyDOMElement();
    await expect(Math.round(box(dot).width)).toBe(8);
    await expect(dot).not.toHaveAttribute('role');
    await expect(canvas.getByTestId('quiet')).toHaveTextContent('–');
  },
};

/** A size of the caller's wins. */
export const SizeIsTheCallers: Story = {
  render: () => <StatusMark tone="info" glyph="i" label="Note" size={30} dataTestId="big" />,
  play: async ({ canvasElement }) => {
    const mark = within(canvasElement).getByTestId('big');
    await expect(Math.round(box(mark).width)).toBe(30);
  },
};
