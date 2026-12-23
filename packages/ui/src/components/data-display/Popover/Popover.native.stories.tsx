import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { useWindowDimensions, type View } from 'react-native';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { Popover } from './Popover.native';
import type { PopoverCorner } from './Popover.types.native';
import { Button } from '../../form/Button/Button.native';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

/** The native popover at each edge of the window, with long text, with tall content, and as a notice. */
const meta: Meta<typeof Popover> = {
  title: 'Overlays/Popover/Native',
  component: Popover,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:Popover'],
};

export default meta;
type Story = StoryObj;

const LONG =
  'O estoque deste produto acabou enquanto o pedido era montado. Confira com a cozinha antes de confirmar a quantidade com o cliente.';
const UNDER: PopoverCorner = { vertical: 'bottom', horizontal: 'left' };
const EDGE_GAP = 16;

/** A screen the size of the window, so a corner of it is a corner of the window. */
function Screen({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <Box height={useWindowDimensions().height}>{children}</Box>;
}

interface AnchoredProps {
  name: string;
  at: { top?: number; bottom?: number; left?: number; right?: number };
  children: React.ReactNode;
  onClose?: () => void;
}

/** A button at one corner of the window, and its popover. */
function Anchored({ name, at, children, onClose }: AnchoredProps): React.JSX.Element {
  const anchor = React.useRef<View>(null);
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Box position="absolute" {...at}>
        <Box ref={anchor}>
          <Button size="sm" onClick={() => setOpen(true)}>{name}</Button>
        </Box>
      </Box>
      <Popover
        open={open}
        anchorEl={anchor.current}
        anchorOrigin={UNDER}
        maxWidth={260}
        aria-label={name}
        onClose={() => {
          setOpen(false);
          onClose?.();
        }}
      >
        <Box p={2}>{children}</Box>
      </Popover>
    </>
  );
}

const inWindow = async (paper: HTMLElement): Promise<void> => {
  await waitFor(() => {
    const box = paper.getBoundingClientRect();
    expect(box.left).toBeGreaterThanOrEqual(EDGE_GAP - 1);
    expect(box.top).toBeGreaterThanOrEqual(EDGE_GAP - 1);
    expect(box.right).toBeLessThanOrEqual(window.innerWidth - EDGE_GAP + 1);
    expect(box.bottom).toBeLessThanOrEqual(window.innerHeight - EDGE_GAP + 1);
    expect(box.width).toBeGreaterThan(0);
  });
};

/** Opened from each corner, the long text wraps at the cap and the paper stays in the window. */
export const NearEachEdge: Story = {
  render: () => (
    <Screen>
      <Anchored name="Alto esquerda" at={{ top: 8, left: 8 }}><Text>{LONG}</Text></Anchored>
      <Anchored name="Alto direita" at={{ top: 8, right: 8 }}><Text>{LONG}</Text></Anchored>
      <Anchored name="Baixo esquerda" at={{ bottom: 8, left: 8 }}><Text>{LONG}</Text></Anchored>
      <Anchored name="Baixo direita" at={{ bottom: 8, right: 8 }}><Text>{LONG}</Text></Anchored>
    </Screen>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(document.body);
    for (const name of ['Alto esquerda', 'Alto direita', 'Baixo esquerda', 'Baixo direita']) {
      await userEvent.click(canvas.getByRole('button', { name }));
      const paper = await body.findByTestId('popover-content-paper');
      await inWindow(paper);
      await expect(paper.getBoundingClientRect().width).toBeLessThanOrEqual(260);
      await userEvent.click(body.getByTestId('popover-content-backdrop'));
      await waitFor(() => expect(body.queryByTestId('popover-content-paper')).toBeNull());
    }
  },
};

const closed = fn();

/** Content taller than the window scrolls inside the paper; a tap outside and Back both close it. */
export const TallContent: Story = {
  render: () => (
    <Screen>
      <Anchored name="Abrir a lista" at={{ top: 8, left: 8 }} onClose={closed}>
        {Array.from({ length: 60 }, (_, index) => (
          <Text key={index}>{`Item ${index + 1} do cardápio`}</Text>
        ))}
      </Anchored>
    </Screen>
  ),
  play: async ({ canvasElement }) => {
    closed.mockClear();
    const canvas = within(canvasElement);
    const body = within(document.body);
    await userEvent.click(canvas.getByRole('button', { name: 'Abrir a lista' }));
    const paper = await body.findByTestId('popover-content-paper');
    await inWindow(paper);
    const scroller = paper.firstElementChild as HTMLElement;
    await expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
  },
};

/** The notice over a counter that keeps working under it. */
function Counter(): React.JSX.Element {
  const anchor = React.useRef<View>(null);
  const [count, setCount] = React.useState(1);
  return (
    <Screen>
      <Box p={3} align="start">
      <Box ref={anchor}>
        <Button onClick={() => setCount((now) => now + 1)}>{`Adicionar (${count})`}</Button>
      </Box>
      <Popover
        nonModal
        keepMounted
        open={count >= 3}
        anchorEl={anchor.current}
        anchorOrigin={UNDER}
        variant="bare"
        maxWidth={260}
        paperStyle={{ marginTop: 8 }}
      >
        <Box bg="paper" bordered borderColor="warning" radius="lg" p={2}><Text>{LONG}</Text></Box>
      </Popover>
      <Button variant="outline" onClick={() => setCount(1)}>Recomeçar</Button>
      </Box>
    </Screen>
  );
}

export const Notice: Story = {
  render: () => <Counter />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const add = canvas.getByRole('button', { name: /Adicionar/ });
    const notice = canvas.getByTestId('popover-content');
    await expect(getComputedStyle(notice).opacity).toBe('0');
    await userEvent.click(add);
    await userEvent.click(add);
    await waitFor(() => expect(getComputedStyle(notice).opacity).toBe('1'));
    const paper = canvas.getByTestId('popover-content-paper');
    await waitFor(() => {
      const gap = paper.getBoundingClientRect().top - add.getBoundingClientRect().bottom;
      expect(Math.abs(gap - 8)).toBeLessThanOrEqual(1);
    });
    // The button under the notice still answers: the notice takes no touch.
    const under = canvas.getByRole('button', { name: 'Recomeçar' });
    const spot = under.getBoundingClientRect();
    const hit = document.elementFromPoint(spot.left + spot.width / 2, spot.top + spot.height / 2);
    await expect(under.contains(hit)).toBe(true);
    await userEvent.click(under);
    await waitFor(() => expect(getComputedStyle(notice).opacity).toBe('0'));
  },
};
