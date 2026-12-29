import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, within } from 'storybook/test';

import { GlyphIcon } from './GlyphIcon';
import LockOpenOutlined from './glyphs/LockOpenOutlined';
import { Icon } from './Icon';
import { ICON_PATHS } from './paths.generated';
import { drawnGround } from '../components/data-display/DataViews/__stories__/drawn-ground';
import { Box } from '../components/layout/Box/Box';
import { Text } from '../components/typography/Text';
import { ThemeScope } from '../provider/ThemeScope';
import { getContrastRatio } from '../tokens/color';

const meta: Meta<typeof Icon> = {
  title: 'Utility/Icon/Tests',
  component: Icon,
  parameters: { layout: 'centered', chromatic: { disableSnapshot: false } },
  tags: ['autodocs', 'test', 'component:Icon'],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const DrawsTheGeneratedPath: Story = {
  name: '✏️ Draws The Generated Path',
  args: { name: 'Close', dataTestId: 'close' },
  play: async ({ canvasElement }) => {
    const svg = within(canvasElement).getByTestId('close');
    await expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    await expect(svg.querySelector('path')?.getAttribute('d')).toBe(ICON_PATHS.Close[0]);
    const box = svg.getBoundingClientRect();
    await expect(Math.round(box.width)).toBe(24);
    await expect(Math.round(box.height)).toBe(24);
  },
};

export const DrawsAnImportedGlyph: Story = {
  name: '📦 Draws An Imported Glyph',
  render: () => (
    <Box direction="row" gap={1}>
      <Icon glyph={LockOpenOutlined} size="lg" dataTestId="imported" />
      <Icon name="LockOutlined" size="lg" dataTestId="built-in" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const svg = canvas.getByTestId('imported');
    await expect(svg.querySelector('path')?.getAttribute('d')).toBe(LockOpenOutlined.paths[0]);
    const [imported, builtIn] = [svg, canvas.getByTestId('built-in')].map((el) => el.getBoundingClientRect());
    await expect(Math.round(imported?.width ?? 0)).toBe(32);
    await expect(imported?.height).toBe(builtIn?.height);
  },
};

export const SizesOnTheScale: Story = {
  name: '📐 Sizes On The Scale',
  render: () => (
    <Box direction="row" gap={1} align="end">
      <Icon name="Search" size="xs" dataTestId="xs" />
      <Icon name="Search" size="xl" dataTestId="xl" />
      <Icon name="Search" size={30} dataTestId="n" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(Math.round(canvas.getByTestId('xs').getBoundingClientRect().width)).toBe(16);
    await expect(Math.round(canvas.getByTestId('xl').getBoundingClientRect().width)).toBe(40);
    await expect(Math.round(canvas.getByTestId('n').getBoundingClientRect().width)).toBe(30);
  },
};

export const FixedPxAtAnyTextSize: Story = {
  name: '📌 Fixed Px At Any Text Size',
  render: () => (
    <Box direction="row" gap={1} align="end">
      <Icon name="Search" size="px(20)" dataTestId="fixed" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const glyph = within(canvasElement).getByTestId('fixed');
    const root = document.documentElement;
    const textSize = root.style.fontSize;
    try {
      for (const scale of ['100%', '150%', '200%']) {
        root.style.fontSize = scale;
        await expect(glyph.getBoundingClientRect().width, scale).toBe(20);
        await expect(glyph.getBoundingClientRect().height, scale).toBe(20);
      }
    } finally {
      root.style.fontSize = textSize;
    }
  },
};

/** A glyph of its own size in a sentence, `inline`: its foot is 0.15 of the TEXT's size under the line, at any size. */
export const InlineSitsOnTheLineAtAnySize: Story = {
  name: '📝 Inline Sits On The Line At Any Size',
  render: () => (
    <Box direction="column" gap={1}>
      {[16, 24, 48].map((size) => (
        <Text key={size} as="p">
          Toque em <Icon name="Home" size={`px(${size})`} inline dataTestId={`inline-${size}`} /> para voltar.
        </Text>
      ))}
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const size of [16, 24, 48]) {
      const glyph = canvas.getByTestId(`inline-${size}`);
      const box = glyph.getBoundingClientRect();
      await expect(box.height, String(size)).toBe(size);
      // An empty inline box stands on the baseline.
      const line = document.createElement('span');
      line.style.cssText = 'display:inline-block;width:0;height:0';
      glyph.after(line);
      const under = box.bottom - line.getBoundingClientRect().bottom;
      line.remove();
      const text = Number.parseFloat(window.getComputedStyle(glyph.parentElement as HTMLElement).fontSize);
      await expect(Math.abs(under - text * 0.15), String(size)).toBeLessThan(0.5);
    }
  },
};

export const PaletteFill: Story = {
  name: '🎨 Palette Fill',
  render: () => (
    <Box direction="row" gap={1}>
      <Icon name="Info" color="danger" dataTestId="danger" />
      <Icon name="Info" color="#123456" dataTestId="literal" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const fill = (id: string) => {
      const svg = canvas.getByTestId(id);
      // The web paints through `color` + `fill: currentColor`; native sets `fill`.
      const shape = svg.querySelector('path') as SVGPathElement;
      const own = svg.getAttribute('fill') ?? shape.getAttribute('fill');
      return own && own !== 'currentColor' ? own : window.getComputedStyle(svg).color;
    };
    await expect(fill('danger')).toMatch(/#d32f2f|rgb\(211, 47, 47\)/);
    await expect(fill('literal')).toMatch(/#123456|rgb\(18, 52, 86\)/);
  },
};

/**
 * `ink="onWash"` (FUT-9069): the yellow brand that drew 1.28:1 on a selected
 * row by day, held at the 3:1 non-text floor on the ground drawn under it;
 * the glyph beside it, with no ink, keeps the brand as it is.
 */
export const HeldOnTheSelectedWash: Story = {
  name: '🖍️ Held On The Selected Wash',
  render: () => (
    <ThemeScope theme={{ mode: 'light', palette: { primary: '#FACC15' } }}>
      <Box bg="paper" p={1}>
        <Box direction="row" gap={1} bg="selected" p={1}>
          <Icon name="CheckBox" color="primary" ink="onWash" dataTestId="held" />
          <Icon name="CheckBox" color="primary" dataTestId="raw" />
        </Box>
      </Box>
    </ThemeScope>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const fill = (id: string) => {
      const svg = canvas.getByTestId(id);
      const shape = svg.querySelector('path') as SVGPathElement;
      const own = svg.getAttribute('fill') ?? shape.getAttribute('fill');
      return own && own !== 'currentColor' ? own : window.getComputedStyle(svg).color;
    };
    const held = canvas.getByTestId('held');
    await expect(getContrastRatio(fill('held'), drawnGround(held))).toBeGreaterThanOrEqual(3);
    await expect(fill('raw')).toMatch(/#FACC15|rgb\(250, 204, 21\)/i);
  },
};

export const Accessibility: Story = {
  name: '♿ Accessibility',
  render: () => (
    <Box direction="row" gap={1}>
      <Icon name="Warning" dataTestId="decorative" />
      <Icon name="Warning" label="Atenção" dataTestId="named" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('decorative')).toHaveAttribute('aria-hidden', 'true');
    const named = canvas.getByTestId('named');
    // MUI's SvgIcon names the glyph with a <title>; react-native-svg with aria-label.
    const name = named.getAttribute('aria-label') ?? named.querySelector('title')?.textContent;
    await expect(name).toBe('Atenção');
  },
};

export const NamedWithNoHoverTitle: Story = {
  args: { name: 'Warning', label: 'Atenção', hoverTitle: false },
  play: async ({ canvasElement }) => {
    const icon = within(canvasElement).getByRole('img', { name: 'Atenção' });
    await expect(icon.querySelectorAll('title')).toHaveLength(0);
  },
};

/**
 * The label is read once: it is the name, and never the description too, with
 * the `<title>` or without it. The play function cannot see the accessibility
 * tree; `accessibleNames` has the test runner read it from the browser.
 */
export const NameIsNotRepeated: Story = {
  parameters: {
    accessibleNames: ['icon', 'glyph', 'no-title'].map((testId) => ({ testId, name: 'Atenção', description: '' })),
  },
  render: () => (
    <Box direction="row" gap={1}>
      <Icon name="Warning" label="Atenção" dataTestId="icon" />
      <GlyphIcon glyph={LockOpenOutlined} label="Atenção" dataTestId="glyph" />
      <Icon name="Warning" label="Atenção" hoverTitle={false} dataTestId="no-title" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByRole('img', { name: 'Atenção' })).toHaveLength(3);
  },
};
