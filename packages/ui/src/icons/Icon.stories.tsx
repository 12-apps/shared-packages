/// <reference types="vite/client" />
import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import LockOpenOutlined from './glyphs/LockOpenOutlined';
import { Icon, type IconGlyphProps } from './Icon';
import type { IconGlyph } from './Icon.types';
import { ICON_NAMES } from './paths.generated';
import { Box } from '../components/layout/Box/Box';
import { Text } from '../components/typography/Text/Text';
import { COLOR_VALUES, SIZE_VALUES } from '../tokens/vocabulary';

const meta: Meta<typeof Icon> = {
  title: 'Utility/Icon',
  component: Icon,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'One glyph, both renderers: `name` for a built-in one, `glyph` for one imported from `@12-apps/ui/icons/glyphs/<Name>`. The path data is generated from the installed `@mui/icons-material`, so the native icon is the web icon.',
      },
    },
  },
  tags: ['autodocs', 'component:Icon'],
  argTypes: {
    name: { control: { type: 'select' }, options: ICON_NAMES },
    size: { control: { type: 'select' }, options: [...SIZE_VALUES, 'text'] },
    color: { control: { type: 'select' }, options: [...COLOR_VALUES, 'inherit'] },
    hoverTitle: { control: 'boolean', description: 'Whether the web glyph shows its label as a tooltip on hover; the name stays either way' },
  },
};

export default meta;
type Story<Shown = typeof meta> = StoryObj<Shown>;

export const Default: Story = {
  args: { name: 'CheckCircle', size: 'md', color: 'success', dataTestId: 'icon' },
};

/** Rest the mouse on each: the first shows its label, the second does not, and a screen reader names both. */
export const HoverTitle: Story = {
  render: () => (
    <Box direction="row" gap={2}>
      <Icon name="Warning" label="Atenção" color="warning" />
      <Icon name="Warning" label="Atenção" color="warning" hoverTitle={false} />
    </Box>
  ),
};

export const Gallery: Story = {
  render: () => (
    <Box direction="row" gap={2} wrap>
      {ICON_NAMES.map((name) => (
        <Box key={name} align="center" gap={0.5} width={88} p={1} dataTestId={`glyph-${name}`}>
          <Icon name={name} />
          <Text size="xs" color="secondary">
            {name}
          </Text>
        </Box>
      ))}
    </Box>
  ),
};

/** A screen imports each of these by name; the glob is this page's way to show them all. */
const IMPORTABLE = Object.values(import.meta.glob<IconGlyph>('./glyphs/*.ts', { eager: true, import: 'default' }));

export const ImportedGlyph: Story<IconGlyphProps> = {
  args: { glyph: LockOpenOutlined, size: 'md', color: 'primary', dataTestId: 'icon' },
};

const LINE_CLOSE: IconGlyph = { name: 'LineClose', paths: ['M6 6l12 12M18 6L6 18'], strokeWidth: 2 };
const LINE_CHECK: IconGlyph = { name: 'LineCheck', paths: ['M5 12l5 5 9-10'], strokeWidth: 2 };

/** A glyph with a `strokeWidth` is a line drawing: at its own width, then thicker, and beside a filled one, which has none. */
export const LineGlyphs: Story = {
  render: () => (
    <Box direction="row" gap={2} align="center">
      {[LINE_CLOSE, LINE_CHECK].map((glyph) => (
        <React.Fragment key={glyph.name}>
          <Icon glyph={glyph} dataTestId={`${glyph.name}-own`} />
          <Icon glyph={glyph} strokeWidth={2.4} color="primary" dataTestId={`${glyph.name}-2.4`} />
          <Icon glyph={glyph} strokeWidth={3} size="lg" color="success" dataTestId={`${glyph.name}-3`} />
        </React.Fragment>
      ))}
      <Icon glyph={LockOpenOutlined} dataTestId="filled" />
    </Box>
  ),
};

const ring = (share: number): IconGlyph => ({ name: 'Ring', box: 64, paths: [], strokeWidth: 4, circles: [{ r: 29, strength: 0.32 }, { r: 29, share }] });

/** A glyph with `circles` in a box of its own: the share of a lap round a 64 px disc, in the ink that reads on its fill. */
export const Rings: Story = {
  render: () => (
    <Box direction="row" gap={2}>
      {[0.03, 0.4, 1].map((share) => (
        <Box key={share} bg="success" radius="50%">
          <Icon glyph={ring(share)} size="px(64)" color="success" ink="onFill" dataTestId={`ring-${share}`} />
        </Box>
      ))}
    </Box>
  ),
};

/** `ink="onWhite"`: a glyph on a disc that stays white by night. */
export const OnWhite: Story = {
  render: () => (
    <Box direction="row" gap={2}>
      {([undefined, 'warning'] as const).map((color) => (
        <Box key={color ?? 'body'} bg="white" radius="50%" p={1}>
          <Icon name="Close" color={color} ink="onWhite" dataTestId={`on-white-${color ?? 'body'}`} />
        </Box>
      ))}
    </Box>
  ),
};

export const ImportableGallery: Story = {
  render: () => (
    <Box direction="row" gap={2} wrap>
      {IMPORTABLE.map((glyph) => (
        <Box key={glyph.name} align="center" gap={0.5} width={200} p={1} dataTestId={`glyph-${glyph.name}`}>
          <Icon glyph={glyph} />
          <Text size="xs" color="secondary">
            {glyph.name}
          </Text>
        </Box>
      ))}
    </Box>
  ),
};

export const Sizes: Story = {
  render: () => (
    <Box direction="row" gap={2} align="end">
      {SIZE_VALUES.map((size) => (
        <Icon key={size} name="Search" size={size} dataTestId={`size-${size}`} />
      ))}
      <Icon name="Search" size={48} dataTestId="size-48" />
    </Box>
  ),
};

/** `size="px(N)"` is that very px at any text size, for a glyph in a ring of a fixed size; the number beside it grows with the text on the web. */
export const FixedPx: Story = {
  render: () => (
    <Box direction="row" gap={2} align="center">
      <Icon name="Check" size="px(20)" dataTestId="fixed" />
      <Icon name="Check" size={20} dataTestId="number" />
    </Box>
  ),
};

/** `size="text"`: a glyph inside a sentence follows the size of the words beside it. */
export const InASentence: Story = {
  render: () => (
    <Box gap={2} bg="default">
      {SIZE_VALUES.map((size) => (
        <Text key={size} as="p" size={size}>
          Toque em <Icon name="Home" size="text" color="inherit" /> para voltar ao início.
        </Text>
      ))}
    </Box>
  ),
};

/** `inline`: a glyph of a set size inside a sentence sits on the line as a `text` one does, whatever the size. */
export const SizedInASentence: Story = {
  render: () => (
    <Box gap={2} bg="default">
      {SIZE_VALUES.map((size) => (
        <Text key={size} as="p" size="md">
          Toque em <Icon name="Home" size={size} inline color="inherit" /> para voltar ao início.
        </Text>
      ))}
    </Box>
  ),
};

export const Colors: Story = {
  render: () => (
    <Box direction="row" gap={2}>
      {COLOR_VALUES.map((color) => (
        <Icon key={color} name="Info" color={color} dataTestId={`color-${color}`} />
      ))}
    </Box>
  ),
};
