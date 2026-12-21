import type { Meta, StoryObj } from '@storybook/react-vite';
import type { JSX } from 'react';
import { fn } from 'storybook/test';

import { Box } from '../../../layout/Box';
import { Text } from '../../../typography/Text';
import { QrCamera } from '../QrCamera';
import { PRODUCT_CODE_FORMATS } from '../QrCamera.base';

/**
 * WEB ONLY (this folder is outside the native Storybook's globs): the native
 * `QrCamera` imports `expo-camera`, whose native view modules
 * (`expo-modules-core`'s `NativeViewManagerAdapter`) react-native-web cannot
 * load, so the native Storybook's preview build fails on any story beside the
 * component. The native mapping is covered by `QrCamera.native.test.tsx`.
 *
 * The camera asks for the lens when a story opens with `active`; a browser with
 * no camera, or a refused prompt, leaves the black pane and reports the fault
 * through `onFault` (the Actions panel).
 */
const meta: Meta<typeof QrCamera> = {
  title: 'Media/QrCamera',
  component: QrCamera,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: { active: true, onRead: fn(), onFault: fn(), onLive: fn() },
  render: (args) => (
    <Box width={360} height={480}>
      <QrCamera {...args} />
    </Box>
  ),
};

export default meta;
type Story = StoryObj<typeof meta>;

/** A printed card or ticket strip in Code 128 (a comanda): the wide 1D frame. */
export const Code128: Story = {
  args: { formats: ['code_128'], dataTestId: 'code-128-scanner' },
};

/** A Code 128 card beside the retail codes and the QR, as a counter that reads both asks. */
export const Code128WithProductCodes: Story = {
  args: { formats: [...PRODUCT_CODE_FORMATS, 'code_128'], dataTestId: 'card-and-product-scanner' },
};

/**
 * A verdict longer than the room under the frame, as a host draws one: a
 * surface across 92% of the pane, two or three lines.
 */
function LongVerdict(): JSX.Element {
  return (
    <Box width="92%" bg="paper" radius="lg" px={2} py={1.5}>
      <Text align="center">
        This code is not one of this place&apos;s tables. Point the camera at the QR printed on your table, or ask
        someone at the counter.
      </Text>
    </Box>
  );
}

/**
 * `belowAim` in a short, wide pane (390x318, the width of a phone): there is
 * no room under the frame for three lines, so the verdict rides up over the
 * frame's lower edge and stays whole inside the pane. Below 390 the pane takes
 * the viewport's width; `fullscreen`, so a 320 viewport shows it whole.
 */
export const BelowAimShortPane: Story = {
  parameters: { layout: 'fullscreen' },
  args: { aimRatio: 0.5, dataTestId: 'short-pane-scanner', belowAim: <LongVerdict /> },
  render: (args) => (
    <Box width="100%" maxWidth={390} height={318}>
      <QrCamera {...args} />
    </Box>
  ),
};

/** `belowAim` in a tall pane: the verdict sits under the frame, on its lower edge. */
export const BelowAimTallPane: Story = {
  parameters: { layout: 'fullscreen' },
  args: { dataTestId: 'tall-pane-scanner', belowAim: <LongVerdict /> },
  render: (args) => (
    <Box width="100%" maxWidth={360} height={640}>
      <QrCamera {...args} />
    </Box>
  ),
};

/** `belowAim` under the 1D band, in the same short pane. */
export const BelowAimBand: Story = {
  parameters: { layout: 'fullscreen' },
  args: { formats: PRODUCT_CODE_FORMATS, dataTestId: 'band-scanner', belowAim: <LongVerdict /> },
  render: (args) => (
    <Box width="100%" maxWidth={390} height={318}>
      <QrCamera {...args} />
    </Box>
  ),
};
