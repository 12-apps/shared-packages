import type { Meta, StoryObj } from '@storybook/react-vite';

import { Button } from '../../form/Button';
import { Stack } from '../Stack';
import { Text } from '../../typography/Text';
import { AppFrame } from './AppFrame';

const meta: Meta<typeof AppFrame.Main> = {
  title: 'Layout/AppFrame',
  component: AppFrame.Main,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The app frame: a fixed viewport, its column and the one scroll region (`AppFrame.Main`), padded by the page gutter. `endRoom` keeps the end edge clear for something the host floats over it, so a row\'s trailing action never sits under it.',
      },
    },
  },
  tags: ['autodocs', 'component:AppFrame'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const ROWS = Array.from({ length: 12 }, (_, index) => index + 1);

/** A list whose rows end in an action, the shape a tab resting on the end edge would cover. */
function Rows(): React.JSX.Element {
  return (
    <Stack gap={1}>
      {ROWS.map((row) => (
        <Stack key={row} direction="row" justifyContent="space-between" alignItems="center">
          <Text>{`Row ${String(row)}`}</Text>
          <Button variant="outlined">Edit</Button>
        </Stack>
      ))}
    </Stack>
  );
}

/** The gutter alone: the trailing action ends 16px (24px from md up) from the edge. */
export const Gutter: Story = {
  render: () => (
    <AppFrame>
      <AppFrame.Column>
        <AppFrame.Main dataTestId="app-frame-main">
          <Rows />
        </AppFrame.Main>
      </AppFrame.Column>
    </AppFrame>
  ),
};

/** With a 40px end room: the end padding is the larger of the gutter and 40px. */
export const EndRoom: Story = {
  render: () => (
    <AppFrame>
      <AppFrame.Column>
        <AppFrame.Main dataTestId="app-frame-main" endRoom={40}>
          <Rows />
        </AppFrame.Main>
      </AppFrame.Column>
    </AppFrame>
  ),
};
