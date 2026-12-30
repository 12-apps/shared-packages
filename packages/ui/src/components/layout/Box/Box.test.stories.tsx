import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Box } from './Box';
import { MinContentFloor, RevealAlign as RevealAlignStory } from './Box.stories';
import { Button } from '../../form/Button/Button';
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

export const RoundedScrollKeepsItsRing: Story = {
  name: '⭕ Rounded Scroll Keeps Its Ring',
  render: () => (
    <Box scroll height={80} width={200} radius={24} bordered dataTestId="round">
      <Box height={200} bg="primary" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const box = within(canvasElement).getByTestId('round');
    const scroller = [box, ...Array.from(box.children)].find(
      (element) => window.getComputedStyle(element).overflowY === 'auto',
    ) as HTMLElement;
    // A browser tabs to a scroller by itself; `userEvent.tab` only sees a `tabindex`.
    scroller.tabIndex = 0;
    await userEvent.tab();
    await waitFor(() => expect(scroller).toHaveFocus());
    // The scroller is rounded itself, so its content stops at the corner and its ring follows it.
    await expect(parseFloat(window.getComputedStyle(scroller).borderTopLeftRadius)).toBeGreaterThan(0);
    // The ring is drawn outside the scroller: a clip anywhere around it would cut it away.
    for (let around = scroller.parentElement; around && around !== canvasElement; around = around.parentElement) {
      await expect(window.getComputedStyle(around).overflowY).toBe('visible');
    }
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

/** FUT-6991: an absolute bar over a clipped pane, read off the painted boxes. */
export const PlacementOverPane: Story = {
  name: '📌 Placement Over Pane',
  render: () => (
    <Box position="relative" overflow="hidden" width={240} height={160} bg="neutral" dataTestId="pane">
      <Box position="absolute" top={0} left={0} right={0} height={40} zIndex={2} bg="paper" dataTestId="bar" />
      <Box position="absolute" inset={0} bottom={40} dataTestId="fill" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const pane = canvas.getByTestId('pane').getBoundingClientRect();
    const bar = canvas.getByTestId('bar').getBoundingClientRect();
    const fill = canvas.getByTestId('fill').getBoundingClientRect();
    await expect(bar.top).toBe(pane.top);
    await expect(bar.width).toBe(pane.width);
    await expect(fill.height).toBe(pane.height - 40);
    await expect(window.getComputedStyle(canvas.getByTestId('pane')).overflowY).toBe('hidden');
  },
};

/** FUT-6991: `maxWidth` caps and `aspectRatio` derives the other side. */
export const CappedRatio: Story = {
  name: '📐 Capped Ratio',
  render: () => (
    <Box width={400} dataTestId="outer">
      <Box maxWidth={200} aspectRatio={2} bg="primary" dataTestId="capped" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const capped = within(canvasElement).getByTestId('capped').getBoundingClientRect();
    await expect(capped.width).toBe(200);
    await expect(capped.height).toBe(100);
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

/**
 * FUT-6802: `focusable`, the place a refused save's message takes the focus.
 * The message appears after a press, as a refused save's does, and code moves
 * the focus onto it: it holds the focus, and it is no Tab stop
 * (`tabindex="-1"`), on the web and under react-native-web alike.
 *
 * The focus moves in an effect, after React commits, so the play WAITS for it
 * (`waitFor`). The first version focused on mount and asserted at once: the
 * test runner starts `play` as soon as the story has rendered, before React 18
 * has run the passive effect, so it read `<body>` (FUT-6802, #1299 CI).
 */
function FocusTargetDemo(): React.JSX.Element {
  const [refused, setRefused] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    // Moving the focus onto the message is the screen's own job here, not the test positioning itself.
    // eslint-disable-next-line test-flakiness/no-focus-check -- component behaviour, not a test action
    if (refused) box.current?.focus();
  }, [refused]);
  return (
    <Box direction="column" gap={1}>
      <Button size="sm" onClick={() => setRefused(true)}>
        Salvar
      </Button>
      {refused ? (
        <Box ref={box} focusable p={1} bordered radius="md" dataTestId="focus-target">
          <Text>Não foi possível salvar a tela.</Text>
        </Box>
      ) : null}
    </Box>
  );
}

export const FocusTarget: Story = {
  name: '🎯 Focus Target',
  render: () => <FocusTargetDemo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Salvar' }));
    const target = await canvas.findByTestId('focus-target');
    await expect(target).toHaveAttribute('tabindex', '-1');
    await waitFor(() => expect(target).toHaveFocus());
  },
};

/** The grid's columns and the container's lines, measured where they are drawn: the same on both renderers. */
export const GridUnderContainer: Story = {
  name: '🧱 Grid Under A Container',
  render: () => (
    <Box gap={2}>
      {[960, 600].map((width) => (
        <Box key={width} container="pane" width={width} dataTestId={`pane-${width}`}>
          <Box direction="row" gap={1} below={{ width: 800, container: 'pane', hidden: true }} dataTestId={`gone-${width}`}>
            <Text>only wide</Text>
          </Box>
          <Box columns={2} gap={1} below={{ width: 700, container: 'pane', columns: 1 }} dataTestId={`grid-${width}`}>
            <Box bordered p={1} dataTestId={`a-${width}`}><Text>a</Text></Box>
            <Box bordered p={1} dataTestId={`b-${width}`}><Text>b</Text></Box>
          </Box>
        </Box>
      ))}
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const rect = (id: string) => canvas.getByTestId(id).getBoundingClientRect();
    await waitFor(async () => {
      // Wide: two columns side by side, the line above shown.
      await expect(Math.round(rect('a-960').top)).toBe(Math.round(rect('b-960').top));
      await expect(rect('a-960').width).toBeLessThan(480);
      await expect(rect('gone-960').height).toBeGreaterThan(0);
      // Narrow: one column, the second cell under the first, the line above gone.
      await expect(rect('b-600').top).toBeGreaterThan(rect('a-600').top);
      await expect(Math.round(rect('a-600').width)).toBe(600);
      await expect(window.getComputedStyle(canvas.getByTestId('gone-600')).display).toBe('none');
    });
  },
};

/** The ring, the thick edge and the pointer, read from the painted style on both renderers. */
export const RingEdgeAndPointer: Story = {
  name: '⭕ Ring, Edge And Pointer',
  render: () => (
    <Box p={2} outline={{ width: 2, offset: 1 }} bordered="left" borderWidth={4} borderColor="primary" cursor="pointer" overflowX="hidden" dataTestId="ring">
      <Text>ring</Text>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const style = window.getComputedStyle(within(canvasElement).getByTestId('ring'));
    await expect(style.outlineWidth).toBe('2px');
    await expect(style.outlineStyle).toBe('solid');
    await expect(style.outlineOffset).toBe('1px');
    await expect(style.borderLeftWidth).toBe('4px');
    await expect(style.borderTopWidth).toBe('0px');
    await expect(style.cursor).toBe('pointer');
    await expect(style.overflowX).toBe('hidden');
  },
};

/** A pane beside a long page: it stops at its offset while the page scrolls past, and leaves with its parent. */
export const StickyPane: Story = {
  name: '📌 Sticky Pane',
  // Asserts the scrolled position of a stuck box: React Native has no `sticky`, so native draws the box in place (Box.max-height.native.test.tsx covers it).
  tags: ['native-skip'],
  render: () => (
    <Box scroll height={200} width={300} dataTestId="page">
      <Box direction="row" align="start" gap={2} height={600}>
        <Box position="sticky" top={16} width={100} height={80} bg="paper" bordered dataTestId="pane"><Text>pane</Text></Box>
        <Box dataTestId="content"><Text>content</Text></Box>
      </Box>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = canvas.getByTestId('page');
    const offset = (id: string) => Math.round(canvas.getByTestId(id).getBoundingClientRect().top - page.getBoundingClientRect().top);
    await expect(offset('pane')).toBe(16);
    page.scrollTo(0, 300);
    await waitFor(() => expect(offset('content')).toBe(-300));
    await expect(offset('pane')).toBe(16);
    page.scrollTo(0, 400);
    await waitFor(() => expect(offset('content')).toBe(-400));
  },
};

/** The viewport's height less so many px: long content stops there and scrolls, short content keeps its own height. */
export const ViewportCap: Story = {
  name: '📐 Viewport Cap',
  render: () => (
    <Box direction="row" align="start" gap={2}>
      <Box scroll maxHeight={{ viewportMinus: 200 }} width={120} bordered dataTestId="long"><Box height={4000}><Text>long</Text></Box></Box>
      <Box scroll maxHeight={{ viewportMinus: 200 }} width={120} dataTestId="short"><Box height={40}><Text>short</Text></Box></Box>
      <Box scroll maxHeight={{ viewportMinus: 100000 }} minHeight={48} width={120} dataTestId="floor"><Box height={400}><Text>floor</Text></Box></Box>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const height = (id: string) => Math.round(canvas.getByTestId(id).getBoundingClientRect().height);
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is the viewport itself: the cap is its height less 200, whatever it is
    await expect(height('long')).toBe(window.innerHeight - 200);
    await expect(height('short')).toBe(40);
    await expect(height('floor')).toBe(48);
  },
};

/** `minWidth="min-content"` in a narrow row: the longest word stays whole and the sibling gives way, still seen. With `0` the word runs under the sibling. */
export const MinContentRow: Story = {
  name: '↔️ Min Content Row',
  // Yoga has no content-sized floor: native draws the box as with no `minWidth`.
  tags: ['native-skip'],
  render: MinContentFloor.render,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const rect = (id: string) => canvas.getByTestId(id).getBoundingClientRect();
    /** Where the label's own words end, past its box or not. */
    const wordsEnd = (floor: string) => {
      const range = document.createRange();
      range.selectNodeContents(canvas.getByTestId(`label-${floor}`).firstElementChild as Element);
      return range.getBoundingClientRect().right;
    };
    await expect(wordsEnd('0')).toBeGreaterThan(rect('sibling-0').left);
    await expect(wordsEnd('min-content')).toBeLessThanOrEqual(rect('sibling-min-content').left);
    await expect(rect('sibling-min-content').left).toBeGreaterThanOrEqual(rect('label-min-content').right);
    await expect(rect('sibling-min-content').width).toBeGreaterThanOrEqual(24);
    await expect(rect('sibling-min-content').right).toBeLessThanOrEqual(rect('row-min-content').right);
  },
};

/** jsdom has no layout: where the row really stops, clear of `scrollMarginBottom` or at the top edge. */
export const RevealAlign: Story = {
  ...RevealAlignStory,
  name: '🎯 Reveal Align',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const edges = (align: string) => {
      const row = canvas.getByTestId(`reveal-${align}-row`).getBoundingClientRect();
      const scroller = canvas.getByTestId(`reveal-${align}-scroller`).getBoundingClientRect();
      // Less the scroller's own 1px border.
      return { over: Math.round(row.top - scroller.top - 1), under: Math.round(scroller.bottom - row.bottom - 1) };
    };
    await userEvent.click(canvas.getByTestId('reveal-nearest'));
    await waitFor(() => expect(edges('nearest').under).toBe(56));
    await userEvent.click(canvas.getByTestId('reveal-start'));
    await waitFor(() => expect(edges('start').over).toBe(8));
  },
};
