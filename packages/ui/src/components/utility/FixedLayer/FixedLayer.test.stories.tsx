import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, waitFor, within } from 'storybook/test';

import { AppFrame } from '../../layout/AppFrame';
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

const LAYERS = (['bottom', 'top'] as const).flatMap((edge) =>
  (['column', 'screen'] as const).flatMap((width) =>
    [0, 1.5].map((margin) => ({ edge, width, margin, name: `${edge}-${width}-${margin ? 'margin' : 'flush'}` })),
  ),
);

/** Written in a column with a docked bottom bar that holds the safe area itself, as an app's tab bar does. */
const DOCKED = { edge: 'bottom', width: 'column', margin: 0, name: 'bottom-column-docked' } as const;

/** Its own state: a layer told of its height draws itself again, never the others, which would measure them. */
function ReportingLayer({ name, edge, width, margin }: (typeof LAYERS)[number] | typeof DOCKED): React.JSX.Element {
  const [height, setHeight] = React.useState(0);
  return (
    <FixedLayer edge={edge} width={width} margin={margin} surface="raised" onHeightChange={setHeight} dataTestId={name}>
      <Box height={80}>
        <Text dataTestId={`${name}-reported`}>{String(height)}</Text>
      </Box>
    </FixedLayer>
  );
}

/**
 * The safe area changing while the layers show. A story cannot change it, so
 * `.storybook/safe-area-change.ts` does, and compares each reported height with
 * what the layer covers; `parameters.safeAreaChange` names the layers.
 */
export const FollowsTheSafeAreaWhileShown: Story = {
  args: { children: null },
  parameters: { safeAreaChange: [...LAYERS, DOCKED].map(({ name, edge }) => ({ name, edge })) },
  render: () => (
    <Box minHeight={480}>
      {LAYERS.map((layer) => (
        <ReportingLayer key={layer.name} {...layer} />
      ))}
      <AppFrame.Column bottomInset="calc(52px + env(safe-area-inset-bottom, 0px))">
        <ReportingLayer {...DOCKED} />
      </AppFrame.Column>
    </Box>
  ),
};
