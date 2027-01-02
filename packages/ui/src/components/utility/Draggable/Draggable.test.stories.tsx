import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';

import { Box } from '../../layout/Box';
import { Draggable } from './Draggable';

/** What jsdom cannot see: where a browser draws the box at rest. */
const meta: Meta<typeof Draggable> = {
  title: 'Utility/Draggable/Tests',
  component: Draggable,
  parameters: { layout: 'fullscreen' },
  tags: ['autodocs', 'test', 'component:Draggable'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const ROUND = { width: 64, height: 64 };
const TAB = { width: 40, height: 80 };
/** The window both runners open for this story. */
const WINDOW = { width: 1280, height: 720 };

/**
 * On native this is the view the boxes are held in, so it is as tall as the
 * window: there `inset` only fills the parent, which here has no height.
 */
function Stage(): React.JSX.Element {
  return (
    <Box position="fixed" inset={0} height={WINDOW.height} dataTestId="stage">
      <Draggable spot={{ x: 1 }} size={ROUND} margin={8} sideGap={24} foot={16} dataTestId="held">
        <Box width="px(64)" height="px(64)" radius="full" bg="primary" />
      </Draggable>
      <Draggable spot={{ x: 'center' }} size={ROUND} foot={16} dataTestId="centred">
        <Box width="px(64)" height="px(64)" radius="full" bg="secondary" />
      </Draggable>
      <Draggable spot={{ x: 1, y: 0.5 }} size={TAB} dataTestId="tab">
        <Box width="px(40)" height="px(80)" bg="primary" />
      </Draggable>
      <Draggable spot={{ x: 0, y: 1 }} size={ROUND} margin={8} foot={100} dataTestId="over-the-foot">
        <Box width="px(64)" height="px(64)" radius="full" bg="secondary" />
      </Draggable>
    </Box>
  );
}

/** Each box where its `spot` says, at the size its children draw. */
export const RestsWhereItsSpotSays: Story = {
  args: { spot: { x: 1 }, size: ROUND },
  parameters: { realWindow: WINDOW },
  render: () => <Stage />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const drawn = await canvas.findByTestId('stage');
    await expect(drawn.getBoundingClientRect()).toMatchObject({ top: 0, height: WINDOW.height });
    /** What is left from a box to each edge of the stage, and its size. */
    const edgesOf = (id: string): Record<string, number> => {
      const stage = canvas.getByTestId('stage').getBoundingClientRect();
      const box = canvas.getByTestId(id).getBoundingClientRect();
      const [left, right] = [box.left - stage.left, stage.right - box.right];
      const [top, bottom] = [box.top - stage.top, stage.bottom - box.bottom];
      const { width, height } = box;
      return { left, right, width, height, bottom, acrossOff: left - right, downOff: top - bottom };
    };
    await waitFor(() => expect(edgesOf('held')).toMatchObject({ right: 24, bottom: 16, width: 64, height: 64 }));
    await expect(edgesOf('centred')).toMatchObject({ acrossOff: 0, bottom: 16, width: 64, height: 64 });
    await expect(edgesOf('tab')).toMatchObject({ right: 0, downOff: 0, width: 40, height: 80 });
    await expect(edgesOf('over-the-foot')).toMatchObject({ left: 0, bottom: 100, width: 64, height: 64 });
  },
};
