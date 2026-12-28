import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, waitFor, within } from 'storybook/test';

import { Box } from '../../layout/Box';
import { Text } from '../../typography/Text';
import { FixedLayer } from './FixedLayer';

/** What jsdom cannot see: where the layer's box is, and what a tap beside it reaches. */
const meta: Meta<typeof FixedLayer> = {
  title: 'Utility/FixedLayer/Tests',
  component: FixedLayer,
  parameters: { layout: 'fullscreen' },
  tags: ['autodocs', 'test', 'component:FixedLayer'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** `margin={1.5}`, in px. */
const ROOM = 12;

function Page(): React.JSX.Element {
  const [height, setHeight] = React.useState(0);
  return (
    // On native this is the view the layers are held in, so it is as tall as them.
    <Box minHeight={240}>
      <Text>{`Room ${String(Math.round(height))}`}</Text>
      {/* Edge to edge under the card: what a tap beside the card has to reach. */}
      <FixedLayer width="screen" surface="default" dataTestId="page">
        <Box height={200} />
      </FixedLayer>
      <FixedLayer width="screen" margin={1.5} surface="raised" onHeightChange={setHeight} dataTestId="card">
        <Box height={80}>
          <Text>Card</Text>
        </Box>
      </FixedLayer>
    </Box>
  );
}

export const TapsInTheMarginReachThePage: Story = {
  args: { children: null },
  render: () => <Page />,
  play: async ({ canvasElement }) => {
    const card = await within(document.body).findByTestId('card');
    const page = within(document.body).getByTestId('page');
    await waitFor(() => expect(Math.round(card.getBoundingClientRect().height)).toBe(80));

    const box = card.getBoundingClientRect();
    const around = page.getBoundingClientRect();
    await expect(Math.round(box.left - around.left)).toBe(ROOM);
    await expect(Math.round(around.right - box.right)).toBe(ROOM);
    await expect(Math.round(around.bottom - box.bottom)).toBe(ROOM);

    const middleX = box.left + box.width / 2;
    const middleY = box.top + box.height / 2;
    const reached = (x: number, y: number): boolean => card.contains(document.elementFromPoint(x, y));
    await expect(reached(middleX, middleY)).toBe(true);
    await expect(reached(box.left - ROOM / 2, middleY)).toBe(false);
    await expect(reached(box.right + ROOM / 2, middleY)).toBe(false);
    await expect(reached(middleX, box.bottom + ROOM / 2)).toBe(false);
    await expect(page.contains(document.elementFromPoint(middleX, box.bottom + ROOM / 2))).toBe(true);

    // The room the page is told of reaches the screen's edge, not the box's.
    await waitFor(() => expect(within(canvasElement).getByText(`Room ${String(80 + ROOM)}`)).toBeTruthy());
  },
};
