import type { Meta, StoryObj } from '@storybook/react-vite';

import { QRCode } from './QRCode';

const meta: Meta<typeof QRCode> = {
  title: 'Data Display/QRCode',
  component: QRCode,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: { value: 'https://example.com/mesa/12', title: 'QR code da mesa 12' },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The default side, 128 design px: it grows with the reader's text size on the web. */
export const Default: Story = {};

/** A side spelled `px(N)`: it holds at any text size, for a code in a tile of a fixed size. */
export const FixedSize: Story = {
  args: { size: 'px(200)' },
};

/** The four light modules the spec asks for on a busy background. */
export const QuietZone: Story = {
  args: { quietZone: 4 },
};
