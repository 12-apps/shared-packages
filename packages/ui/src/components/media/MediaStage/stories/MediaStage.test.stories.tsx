import type { Meta, StoryObj } from '@storybook/react-vite';
import type { JSX } from 'react';
import { expect, waitFor, within } from 'storybook/test';

import { CLIP, STILL } from './clip';
import { Box } from '../../../layout/Box';
import { MediaStage, StageImage, StageVideo } from '../index';

/** Only a browser lays a picture out, blurs it and plays it, so that is asked here. WEB ONLY, as MediaStage.stories.tsx says. */
const meta: Meta<typeof MediaStage> = {
  title: 'Media/MediaStage/Tests',
  component: MediaStage,
  parameters: { layout: 'fullscreen' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const boxOf = (element: Element): number[] => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return [left, top, width, height].map(Math.round);
};

function Stage({ children }: { children: JSX.Element }): JSX.Element {
  return (
    <Box width={300} height={200}>
      <MediaStage>{children}</MediaStage>
    </Box>
  );
}

/** Drawn at a quarter of the stage, the backdrop reaches past every edge of it once scaled. */
export const BackdropCoversTheStage: Story = {
  render: () => (
    <Stage>
      <StageImage src={STILL} fit="contain" treatment="backdrop" />
    </Stage>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [left = 0, top = 0, width = 0, height = 0] = boxOf(canvas.getByTestId('media-stage'));
    const [backLeft = 0, backTop = 0, backWidth = 0, backHeight = 0] = boxOf(canvas.getByTestId('stage-image'));
    await expect([width, height]).toEqual([300, 200]);
    await expect(backLeft < left && backTop < top).toBe(true);
    await expect([backWidth, backHeight]).toEqual([330, 220]);
  },
};

export const VideoFillsTheStageAndPlays: Story = {
  render: () => (
    <Stage>
      <StageVideo src={CLIP} fit="cover" stallSeconds={10} />
    </Stage>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const video = canvas.getByTestId<HTMLVideoElement>('stage-video');
    await expect(boxOf(video)).toEqual(boxOf(canvas.getByTestId('media-stage')));
    await waitFor(async () => expect(video.currentTime).toBeGreaterThan(0), { timeout: 5000 });
  },
};
