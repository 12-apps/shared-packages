import type { Meta, StoryObj } from '@storybook/react-vite';
import type { JSX } from 'react';
import { fn } from 'storybook/test';

import { Box } from '../../../layout/Box';
import { VideoEmbed } from '../VideoEmbed';

/**
 * WEB ONLY (this folder is outside the native Storybook's globs): the native
 * `VideoEmbed` draws `react-native-webview`, which has no react-native-web
 * build. The native mapping is covered by `VideoEmbed.native.test.tsx`.
 *
 * The stories ask YouTube for the player. With no connection the box stays
 * empty and `onError` reports it (the Actions panel).
 */
const meta: Meta<typeof VideoEmbed> = {
  title: 'Media/VideoEmbed',
  component: VideoEmbed,
  parameters: { layout: 'padded' },
  tags: ['autodocs'],
  args: { provider: 'youtube', videoId: 'aqz-KE-bpKQ', title: 'Big Buck Bunny', onError: fn(), onReady: fn() },
  render: (args): JSX.Element => (
    <Box maxWidth={640}>
      <VideoEmbed {...args} />
    </Box>
  ),
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** With captions asked for in one language. */
export const Captions: Story = { args: { captionLanguage: 'en' } };

/** An id the provider cannot have: the empty box a host replaces with its own message. */
export const Invalid: Story = { args: { videoId: 'nope' } };
