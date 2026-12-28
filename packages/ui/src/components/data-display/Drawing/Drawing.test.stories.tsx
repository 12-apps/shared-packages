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

/** Sized by `width` and `height` with no `viewBox`: it fills the box, as with one. */
export const SizedWithoutViewBox: Story = {
  args: {
    svg: `<svg width="480" height="240">
  <rect width="480" height="240" fill="#f4efe6"/>
  <circle cx="240" cy="120" r="100" fill="#35618e"/>
</svg>`,
  },
  play: async ({ canvasElement }) => expectDrawn(canvasElement),
};

/** An editor's export: colours and the namespace declared as entities in the DOCTYPE. */
export const EntitiesFromAnEditorExport: Story = {
  args: {
    svg: `<?xml version="1.0"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [
  <!ENTITY ns_svg "http://www.w3.org/2000/svg">
  <!ENTITY blue "#35618e">
]>
<svg xmlns="&ns_svg;" viewBox="0 0 240 120">
  <rect width="240" height="120" fill="#f4efe6"/>
  <rect x="20" y="20" width="200" height="80" fill="&blue;"/>
</svg>`,
  },
  play: async ({ canvasElement }) => expectDrawn(canvasElement),
};

/** A path is drawn as far as its first error, and a bad value is left out. */
export const PathAndValueWithErrors: Story = {
  args: {
    svg: `<svg viewBox="0 0 240 120">
  <rect width="240" height="120" fill="#f4efe6"/>
  <path d="M20 100 L80 20 L140 100 L oops 200 20" fill="none" stroke="#35618e" stroke-width="8"/>
  <rect x="160" y="40" width="60" height="40" fill="#1d1d1d" stroke-width="thick"/>
</svg>`,
  },
  play: async ({ canvasElement }) => expectDrawn(canvasElement),
};

/** The spaces a text draws, and a `style` that says otherwise than its attribute. */
export const SpacedAndStyledText: Story = {
  args: {
    svg: `<svg viewBox="0 0 240 120">
  <rect width="240" height="120" fill="#f4efe6"/>
  <text x="12" y="34" font-size="18" fill="#1d1d1d"><tspan>Mesa</tspan> <tspan>4</tspan></text>
  <text x="12" y="70" font-size="40" style="font-size: 18px; fill: #35618e !important" fill="#b3261e">
    <tspan>Sacada,</tspan>
    <tspan>2 lugares</tspan>
  </text>
  <g fill="#b3261e" style="fill: #35618e"><rect x="12" y="86" width="216" height="16"/></g>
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
