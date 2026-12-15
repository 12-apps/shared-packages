import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';

import { WidthQuery } from './WidthQuery';
import { Box } from '../Box';
import { Text } from '../../typography/Text';

const meta: Meta<typeof WidthQuery> = {
  title: 'Layout/WidthQuery/Tests',
  component: WidthQuery,
  parameters: { layout: 'centered' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

function Probe({ width }: { width: number }) {
  return (
    <Box width={width}>
      <WidthQuery dataTestId="query">
        {(measured) => <Text dataTestId="width">{measured === null ? 'none' : String(Math.round(measured))}</Text>}
      </WidthQuery>
    </Box>
  );
}

/** The children get the width the box is given. */
export const ReadsItsOwnWidth: Story = {
  render: () => <Probe width={320} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByTestId('width')).toHaveTextContent('320'));
    await expect(Math.round(canvas.getByTestId('query').getBoundingClientRect().width)).toBe(320);
  },
};
