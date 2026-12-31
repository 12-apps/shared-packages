import { Image } from './Image';
import { Stack } from '../../layout/Stack';
import { Text } from '../../typography/Text';
import type { Meta, StoryObj } from '@storybook/react-vite';

/** A drawn picture of a known size, so a story shows how each prop treats it. */
function picture(width: number, height: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="currentColor" opacity="0.2"/><circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) / 3}" fill="currentColor" opacity="0.5"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const meta: Meta<typeof Image> = {
  title: 'Media/Image',
  component: Image,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: 'A picture sized, fitted and rounded from neutral props, the same on the web and on a device.',
      },
    },
  },
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof Image>;

export const Default: Story = {
  args: { src: picture(400, 200), alt: 'A wide picture', width: 240, height: 120, radius: 'md' },
};

/** A box of its own: the picture covers it, or is shown whole inside it. */
export const Fit: Story = {
  render: () => (
    <Stack direction="row" gap={2}>
      <Image src={picture(400, 200)} alt="Cover" width={120} height={120} fit="cover" />
      <Image src={picture(400, 200)} alt="Contain" width={120} height={120} fit="contain" />
    </Stack>
  ),
};

/**
 * No box, only limits: a picture larger than 160 is scaled down with its shape
 * kept, and a smaller one keeps its own size.
 */
export const MaxSize: Story = {
  render: () => (
    <Stack gap={2}>
      <Text>400 by 200, drawn 160 by 80</Text>
      <Image src={picture(400, 200)} alt="Wide" maxWidth={160} maxHeight={160} fit="contain" />
      <Text>200 by 400, drawn 80 by 160</Text>
      <Image src={picture(200, 400)} alt="Tall" maxWidth={160} maxHeight={160} fit="contain" />
      <Text>40 by 40, drawn 40 by 40</Text>
      <Image src={picture(40, 40)} alt="Small" maxWidth={160} maxHeight={160} fit="contain" />
    </Stack>
  ),
};

/** Fetched at once and set on the text line, as a plain `<img>` is. */
export const EagerInline: Story = {
  args: { src: picture(80, 80), alt: 'A picked file', maxWidth: 160, maxHeight: 160, loading: 'eager', inline: true },
};
