import type { Meta, StoryObj } from '@storybook/react-vite';
import type { JSX } from 'react';

import { Box } from '../../../layout/Box';
import { HtmlFrame } from '../HtmlFrame';

const EMAIL = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Your receipt</title></head>
  <body style="margin:0;padding:24px;font-family:Arial,sans-serif;color:#1f2933">
    <h1 style="font-size:22px;margin:0 0 12px">Your receipt</h1>
    <p>Thank you for your order. We will write again when it leaves the shop.</p>
    <p><a href="https://example.com/orders/1" target="_blank">See the order</a></p>
  </body>
</html>`;

/**
 * WEB ONLY (this folder is outside the native Storybook's globs): the native
 * `HtmlFrame` draws `react-native-webview`, which has no react-native-web
 * build. The native mapping is covered by `HtmlFrame.native.test.tsx`.
 */
const meta: Meta<typeof HtmlFrame> = {
  title: 'Media/HtmlFrame',
  component: HtmlFrame,
  parameters: { layout: 'padded' },
  tags: ['autodocs'],
  args: { html: EMAIL, title: 'Preview: Your receipt', height: 260 },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** White in the dark theme too: the document is written for white paper. */
export const Default: Story = {};

/** A phone's width, inside an edge of the screen's own. */
export const PhoneWidth: Story = {
  render: (args): JSX.Element => (
    <Box bordered radius="md" overflow="hidden" width={322}>
      <HtmlFrame {...args} width={320} />
    </Box>
  ),
};

/** Half the parent, and shorter than the document: it scrolls inside. */
export const ScrollsInside: Story = { args: { width: '50%', height: 120 } };
