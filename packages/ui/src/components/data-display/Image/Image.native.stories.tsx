import type { Meta, StoryObj } from '@storybook/react-vite';

import { Image } from './Image.native';
import { Box } from '../../layout/Box/Box.native';

// `charset=utf-8`, not `utf8`: react-native-web encodes a `;utf8,` address a second time and draws nothing.
const PICTURE = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="steelblue"/><circle cx="400" cy="300" r="180" fill="white" fill-opacity="0.35"/></svg>',
)}`;

const meta: Meta<typeof Image> = {
  title: 'Data Display/Image/Native',
  component: Image,
  parameters: { layout: 'centered' },
  tags: ['test', 'component:Image'],
  args: { src: PICTURE, alt: 'A pale disc on blue', width: 240, height: 160 },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Fits: Story = {
  render: (args) => (
    <Box direction="row" gap={2} align="center">
      {(['cover', 'contain', 'fill', 'none'] as const).map((fit) => (
        <Image key={fit} {...args} width={120} height={120} fit={fit} />
      ))}
    </Box>
  ),
};

export const Radii: Story = {
  render: (args) => (
    <Box direction="row" gap={2} align="center">
      {(['none', 'sm', 'md', 'lg', 'full'] as const).map((radius) => (
        <Image key={radius} {...args} width={96} height={96} radius={radius} />
      ))}
    </Box>
  ),
};
