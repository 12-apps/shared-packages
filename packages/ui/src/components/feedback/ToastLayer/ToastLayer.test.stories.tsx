import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { ToastCard, ToastSurface } from './ToastCard';
import { ToastFrame, ToastLane, ToastLayer } from './ToastLayer';
import { Button } from '../../form/Button';
import { Box } from '../../layout/Box';

const onAction = fn();
const onClose = fn();
const onPage = fn();
const noop = () => {};

const meta: Meta<typeof ToastLayer> = {
  title: 'Feedback/ToastLayer/Tests',
  component: ToastLayer,
  parameters: { layout: 'fullscreen' },
  tags: ['test'],
  render: () => (
    <Box height={480} justify="end" p={2}>
      <Button onClick={onPage}>Na página</Button>
      <ToastLayer>
        <ToastLane>
          <ToastFrame role="status" onPause={noop} onResume={noop}>
            <ToastCard message="Item removido" severity="neutral" actions={[{ label: 'Desfazer' }]} dismissible dismissLabel="Fechar aviso" onAction={onAction} onClose={onClose} />
          </ToastFrame>
        </ToastLane>
      </ToastLayer>
    </Box>
  ),
  beforeEach: () => {
    [onAction, onClose, onPage].forEach((spy) => spy.mockClear());
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The action and the close button answer, by name. */
export const CardAnswersItsButtons: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(await page.findByRole('button', { name: 'Desfazer' }));
    await expect(onAction).toHaveBeenCalledTimes(1);
    await userEvent.click(page.getByRole('button', { name: 'Fechar aviso' }));
    await expect(onClose).toHaveBeenCalledTimes(1);
  },
};

const WIDTHS = [320, 360, 390, 412];
const LONG = 'Não foi possível enviar o pedido para a cozinha. Confira a internet e tente de novo.';
const CARDS = [
  { message: 'Item removido', actions: ['Desfazer'] },
  { message: 'Item removido', actions: ['Tentar novamente', 'Abrir o pedido'] },
  { message: LONG, actions: ['Tentar novamente'] },
  { message: LONG, actions: ['Tentar novamente', 'Abrir o pedido'] },
];

/** Whole px a card's buttons stand outside it, on the worst side. */
const spill = (card: HTMLElement): number => {
  const frame = card.getBoundingClientRect();
  return Math.max(
    ...within(card).getAllByRole('button').map((button) => {
      const { left, right, top, bottom } = button.getBoundingClientRect();
      return Math.round(Math.max(frame.left - left, right - frame.right, frame.top - top, bottom - frame.bottom));
    }),
  );
};

/** Sets the browser's text size and waits for the sizes that ease to it (a Button's do) to stop. */
const readAt = async (root: HTMLElement, size: number): Promise<void> => {
  root.style.fontSize = `${size}%`;
  // Reading a box first starts the transitions, so the list has them.
  root.getBoundingClientRect();
  await Promise.allSettled(root.ownerDocument.getAnimations().map((animation) => animation.finished));
};

/** No button leaves its card on a phone, whatever text size the browser is set to. */
export const ButtonsStayInTheCardAtAnyTextSize: Story = {
  render: () => (
    <Box p={2}>
      {WIDTHS.flatMap((width) =>
        CARDS.map(({ message, actions }) => (
          // The column's own width on that screen: the edge gap grows with the text.
          <Box key={`${width}-${message}-${actions.length}`} sx={{ width: `calc(${width}px - 1.5rem)` }}>
            <ToastCard testId={`card-${width}`} message={message} severity="error" actions={actions.map((label) => ({ label }))} dismissible dismissLabel="Fechar aviso" onAction={onAction} onClose={onClose} />
          </Box>
        )),
      )}
    </Box>
  ),
  play: async ({ canvas, canvasElement }) => {
    const root = canvasElement.ownerDocument.documentElement;
    const before = root.style.fontSize;
    const restSize = parseFloat(getComputedStyle(canvas.getAllByRole('button', { name: 'Desfazer' })[0] as HTMLElement).fontSize);
    try {
      for (const size of [100, 125, 150, 175, 200]) {
        await readAt(root, size);
        const label = canvas.getAllByRole('button', { name: 'Desfazer' })[0] as HTMLElement;
        await expect(parseFloat(getComputedStyle(label).fontSize)).toBeCloseTo((restSize * size) / 100, 1);
        for (const width of WIDTHS) {
          const cards = canvas.getAllByTestId(`card-${width}`);
          await expect(cards).toHaveLength(CARDS.length);
          await expect({ size, width, spill: cards.map(spill).filter((px) => px > 0) }).toEqual({ size, width, spill: [] });
        }
      }
    } finally {
      root.style.fontSize = before;
    }
  },
};

/** Over the button's own colour: its edge is the card's ink, and so is the ring the keyboard's focus draws. */
export const AButtonIsEdgedAndRingedInTheInk: Story = {
  render: () => (
    <Box p={2}>
      <ToastSurface testId="receipt">
        <Button variant="outline" color="primary">Imprimir</Button>
      </ToastSurface>
    </Box>
  ),
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: 'Imprimir' });
    const ink = getComputedStyle(canvas.getByTestId('receipt')).color;
    const channels = (color: string) => color.match(/[\d.]+/g)?.slice(0, 3);
    await waitFor(() => expect(channels(getComputedStyle(button).borderTopColor)).toEqual(channels(ink)));
    await expect(getComputedStyle(button).outlineStyle).toBe('none');
    await userEvent.tab();
    await waitFor(() => expect(button).toHaveFocus());
    await waitFor(() => expect(getComputedStyle(button).outlineStyle).toBe('solid'));
    await expect(getComputedStyle(button).outlineColor).toBe(ink);
  },
};

/** The layer covers the page and takes no click but the card's. */
export const PageUnderItIsPressed: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(await page.findByRole('button', { name: 'Na página' }));
    await expect(onPage).toHaveBeenCalledTimes(1);
  },
};
