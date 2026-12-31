import type { Meta, StoryObj } from '@storybook/react-vite';
import type { JSX } from 'react';
import { fn } from 'storybook/test';

import { CLIP, STILL } from './clip';
import { Box } from '../../../layout/Box';
import { MediaStage, StageEmbed, StageImage, StageVideo } from '../index';

/**
 * WEB ONLY (this folder is outside the native Storybook's globs): the native
 * video and player draw `react-native-webview`, which has no react-native-web
 * build. The native mapping is covered by `MediaStage.native.test.tsx`.
 */
const meta: Meta<typeof MediaStage> = {
  title: 'Media/MediaStage',
  component: MediaStage,
  parameters: { layout: 'padded' },
  tags: ['autodocs'],
  render: (args): JSX.Element => (
    <Box width={640} height={360}>
      <MediaStage {...args} />
    </Box>
  ),
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The whole picture over a blurred, darkened copy of itself. */
export const Default: Story = {
  args: {
    children: (
      <>
        <StageImage src={STILL} fit="contain" treatment="backdrop" />
        <StageImage src={STILL} fit="contain" alt="An orange circle" />
      </>
    ),
  },
};

/** The picture fills the stage and its overflow is cropped. */
export const Cover: Story = { args: { children: <StageImage src={STILL} fit="cover" alt="An orange circle" /> } };

/** Muted, looping, with nothing to press. */
export const Video: Story = {
  args: { children: <StageVideo src={CLIP} fit="contain" stallSeconds={10} alt="A square crossing the screen" onFail={fn()} /> },
};

/** A source that cannot play: the poster stays and `onFail` is told once. */
export const VideoThatFails: Story = {
  args: { children: <StageVideo src="data:video/webm;base64,AAAA" poster={STILL} fit="contain" stallSeconds={10} onFail={fn()} /> },
};

/** A provider's player over a still. With no connection the still stays and `onFail` says `offline`. */
export const Embed: Story = {
  args: {
    children: (
      <>
        <StageImage src={STILL} fit="contain" />
        <StageEmbed provider="youtube" videoId="aqz-KE-bpKQ" fit="contain" stallSeconds={20} alt="Big Buck Bunny" onFail={fn()} />
      </>
    ),
  },
};

/** A vertical video, whose `shape` the host knows: the player's frame is the video's own, with no black bars inside it. */
export const VerticalEmbed: Story = {
  args: {
    children: (
      <>
        <StageImage src={STILL} fit="contain" treatment="backdrop" />
        <StageEmbed provider="youtube" videoId="aqz-KE-bpKQ" shape={{ width: 720, height: 1280 }} fit="contain" stallSeconds={20} alt="A vertical video" onFail={fn()} />
      </>
    ),
  },
};
