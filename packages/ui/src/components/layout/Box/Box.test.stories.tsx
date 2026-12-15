import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, fn, waitFor, within } from 'storybook/test';

import { Box } from './Box';
import { Text } from '../../typography/Text/Text';

const meta: Meta<typeof Box> = {
  title: 'Layout/Box/Tests',
  component: Box,
  parameters: { layout: 'centered', chromatic: { disableSnapshot: false } },
  tags: ['autodocs', 'test', 'component:Box'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The same numbers on both renderers: these assertions read the painted
 * style, so they pass against MUI's `sx` and against react-native-web alike.
 */
export const SpacingScale: Story = {
  name: '📏 Spacing Scale',
  render: () => (
    <Box p={2} px={3} mt={1} dataTestId="scale">
      <Text>scale</Text>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const box = within(canvasElement).getByTestId('scale');
    const style = window.getComputedStyle(box);
    await expect(style.paddingTop).toBe('16px');
    await expect(style.paddingBottom).toBe('16px');
    await expect(style.paddingLeft).toBe('24px');
    await expect(style.paddingRight).toBe('24px');
    await expect(style.marginTop).toBe('8px');
  },
};

export const FlexRow: Story = {
  name: '↔️ Flex Row',
  render: () => (
    <Box direction="row" gap={1} align="center" justify="between" width={240} dataTestId="flex">
      <Box dataTestId="a" p={1} bg="primary" />
      <Box dataTestId="b" p={1} bg="secondary" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const style = window.getComputedStyle(canvas.getByTestId('flex'));
    await expect(style.display).toBe('flex');
    await expect(style.flexDirection).toBe('row');
    await expect(style.alignItems).toBe('center');
    await expect(style.justifyContent).toBe('space-between');
    await expect(style.gap).toBe('8px');
    const a = canvas.getByTestId('a').getBoundingClientRect();
    const b = canvas.getByTestId('b').getBoundingClientRect();
    await expect(b.left).toBeGreaterThan(a.right);
  },
};

export const SurfaceAndBorder: Story = {
  name: '🎨 Surface and Border',
  render: () => <Box p={2} bg="primary" radius="lg" bordered dataTestId="surface" />,
  play: async ({ canvasElement }) => {
    const style = window.getComputedStyle(within(canvasElement).getByTestId('surface'));
    await expect(style.backgroundColor).toBe('rgb(99, 102, 241)');
    await expect(style.borderTopLeftRadius).toBe('8px');
    await expect(style.borderTopWidth).toBe('1px');
  },
};

/**
 * The station's narrow column (FUT-5908) in miniature: the panel grows and
 * never shrinks, the band shrinks from its 250px basis and stops at its 152px
 * floor. The heights are what both renderers lay out.
 */
export const FlexItemsShareTheColumn: Story = {
  name: '📐 Flex Items Share The Column',
  render: () => (
    <Box direction="column" height={300} width={200} dataTestId="column">
      <Box grow={1} shrink={0} basis="auto" dataTestId="panel">
        <Box height={100} bg="primary" />
      </Box>
      <Box grow={0} shrink={1} basis={250} minHeight={152} bg="secondary" dataTestId="band" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const panel = canvas.getByTestId('panel').getBoundingClientRect();
    const band = canvas.getByTestId('band').getBoundingClientRect();
    // 300 = 100 (the panel's content, never less) + 200 (the band, shrunk from 250).
    await expect(Math.round(panel.height)).toBe(100);
    await expect(Math.round(band.height)).toBe(200);
  },
};

export const FlexItemFloor: Story = {
  name: '🧱 Flex Item Floor',
  render: () => (
    <Box direction="column" height={300} width={200} dataTestId="column">
      <Box grow={1} shrink={0} basis="auto" dataTestId="panel">
        <Box height={200} bg="primary" />
      </Box>
      <Box grow={0} shrink={1} basis={250} minHeight={152} bg="secondary" dataTestId="band" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The band would have to be 100px to fit; it stops at its floor and the column overflows.
    await expect(Math.round(canvas.getByTestId('panel').getBoundingClientRect().height)).toBe(200);
    await expect(Math.round(canvas.getByTestId('band').getBoundingClientRect().height)).toBe(152);
  },
};

export const ScrollsWhenItOverflows: Story = {
  name: '📜 Scrolls When It Overflows',
  render: () => (
    <Box scroll height={80} width={200} dataTestId="scroll">
      <Box height={200} bg="primary" dataTestId="tall" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const box = canvas.getByTestId('scroll');
    await expect(Math.round(box.getBoundingClientRect().height)).toBe(80);
    await expect(Math.round(canvas.getByTestId('tall').getBoundingClientRect().height)).toBe(200);
    // The web scrolls the box itself; native scrolls the ScrollView inside it.
    const scroller = [box, ...Array.from(box.children)].find(
      (element) => window.getComputedStyle(element).overflowY === 'auto',
    );
    await expect(scroller).toBeDefined();
    // The scroller is held to the box's 80px while its 200px content overflows it.
    await expect(Math.round(scroller!.getBoundingClientRect().height)).toBe(80);
  },
};

export const ScrollFitsWhatItHolds: Story = {
  name: '📏 Scroll Fits What It Holds',
  render: () => (
    <Box scroll width={200} dataTestId="fits">
      <Box height={60} bg="primary" dataTestId="held" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // With no height of its own, a scrolling box is as tall as what it holds.
    await expect(Math.round(canvas.getByTestId('fits').getBoundingClientRect().height)).toBe(60);
    await expect(Math.round(canvas.getByTestId('held').getBoundingClientRect().height)).toBe(60);
  },
};

export const BlockByDefault: Story = {
  name: '⬛ Block By Default',
  render: () => (
    <Box dataTestId="block">
      <Text>plain</Text>
    </Box>
  ),
  // react-native-web's View is always a flex column; MUI's Box is a block.
  // Stacked children look the same either way, so only the web asserts `block`.
  tags: ['native-skip'],
  play: async ({ canvasElement }) => {
    const style = window.getComputedStyle(within(canvasElement).getByTestId('block'));
    await expect(style.display).toBe('block');
  },
};

/**
 * `onWidthChange` reports the box's laid-out width on both renderers, once.
 * The spy is explicit: an implicit action would throw when the box calls it.
 */
export const ReportsItsWidth: Story = {
  name: '📐 Reports Its Width',
  args: { onWidthChange: fn() },
  render: (args) => (
    <Box width={320} bg="paper" onWidthChange={args.onWidthChange} dataTestId="measured">
      <Text>measured</Text>
    </Box>
  ),
  play: async ({ args, canvasElement }) => {
    await expect(within(canvasElement).getByTestId('measured')).toBeInTheDocument();
    await waitFor(() => expect(args.onWidthChange).toHaveBeenCalledWith(320));
    await expect(args.onWidthChange).toHaveBeenCalledTimes(1);
  },
};

/**
 * `raised` and `sunken` are the host's named surfaces. Neither preview theme
 * names any, so here they paint what they fall back to on both renderers:
 * `raised` the paper, `sunken` the page. The web's reading of a host that does
 * name them is in `Box.test.tsx`.
 */
export const NamedSurfaces: Story = {
  name: '🎨 Named Surfaces',
  render: () => (
    <Box direction="row" gap={1}>
      <Box bg="paper" p={1} dataTestId="paper"><Text>paper</Text></Box>
      <Box bg="raised" p={1} dataTestId="raised"><Text>raised</Text></Box>
      <Box bg="default" p={1} dataTestId="page"><Text>page</Text></Box>
      <Box bg="sunken" p={1} dataTestId="sunken"><Text>sunken</Text></Box>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const paintOf = (id: string): string => window.getComputedStyle(canvas.getByTestId(id)).backgroundColor;
    await expect(paintOf('raised')).not.toBe('rgba(0, 0, 0, 0)');
    await expect(paintOf('raised')).toBe(paintOf('paper'));
    await expect(paintOf('sunken')).toBe(paintOf('page'));
  },
};
