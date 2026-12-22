import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';

import { Drawing } from './Drawing';
import { Box } from '../../layout/Box/Box';

const meta: Meta<typeof Drawing> = {
  title: 'Data Display/Drawing/Tests',
  component: Drawing,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'test', 'component:Drawing'],
  args: { width: 240, height: 120, label: 'Drawing', dataTestId: 'drawing' },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The browser decoded the document: an `<img>` it refused has no natural width. */
async function expectDrawn(canvasElement: HTMLElement): Promise<void> {
  const picture = await within(canvasElement).findByRole('img', { name: 'Drawing' });
  // A device draws vectors and has no `<img>` to ask.
  if (picture instanceof HTMLImageElement) {
    await waitFor(() => expect(picture.naturalWidth).toBeGreaterThan(0));
  }
}

/** `#`, `%`, both quotes, accents, an emoji and line breaks, written as they are. */
export const CharactersThatNeedEncoding: Story = {
  args: {
    svg: `<svg viewBox="0 0 240 120">
  <rect width="240" height="120" fill="#f4efe6"/>
  <text x="12" y="34" font-size="18" fill="#1d1d1d" font-family='sans-serif'>100% "pão" d'água #7</text>
  <text x="12" y="74" font-size="18" fill="#35618e">ação · coração 🍞</text>
</svg>`,
  },
  play: async ({ canvasElement }) => expectDrawn(canvasElement),
};

/** A document with a prolog, no `xmlns`, and `currentColor`. */
export const HandWrittenDocument: Story = {
  args: {
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<!-- exported -->
<svg viewBox="0 0 240 120">
  <rect width="240" height="120" fill="#ffffff"/>
  <path d="M20 90 L80 20 L140 90 Z" fill="currentColor"/>
</svg>`,
  },
  play: async ({ canvasElement }) => expectDrawn(canvasElement),
};

/** Text that is not a drawing leaves its box empty and the rest of the screen standing. */
export const Malformed: Story = {
  render: (args) => (
    <Box>
      <Drawing {...args} svg="" label="Empty text" dataTestId="empty" />
      <Drawing {...args} svg="<svg viewBox='0 0 1 1'><rect" label="Cut short" dataTestId="cut" />
      <Drawing {...args} svg="<svg><rect></circle></svg>" label="Mismatched tags" dataTestId="mismatched" />
      <Drawing {...args} svg="not a drawing" label={undefined} dataTestId="words" />
      after the drawings
    </Box>
  ),
  args: { svg: '' },
};
