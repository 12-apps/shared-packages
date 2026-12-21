import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { Box } from '../../../layout/Box';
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
