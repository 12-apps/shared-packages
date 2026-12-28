import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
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

/** Whole px of a label past the end of its own button, on the worst one. */
const cutLabel = (card: HTMLElement): number =>
  Math.max(...within(card).getAllByRole('button').map((button) => button.scrollWidth - button.clientWidth));

/** Sets the browser's text size and waits for the sizes that ease to it (a Button's do) to stop. */
const readAt = async (root: HTMLElement, size: number): Promise<void> => {
  root.style.fontSize = `${size}%`;
  // Reading a box first starts the transitions, so the list has them.
  root.getBoundingClientRect();
  await Promise.allSettled(root.ownerDocument.getAnimations().map((animation) => animation.finished));
};

/** No button leaves its card on a phone, and no label its button, whatever text size the browser is set to. */
export const ButtonsStayInTheCardAtAnyTextSize: Story = {
  // The browser's text size reaches `rem` alone, and native writes none.
  tags: ['native-skip'],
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
          await expect({ size, width, cut: cards.map(cutLabel).filter((px) => px > 1) }).toEqual({ size, width, cut: [] });
        }
      }
    } finally {
      root.style.fontSize = before;
    }
  },
};

/** `text`: the browser's text size. A device's own is not the page's, so the last screen is short at any. */
const SHORT_SCREENS = [
  { text: 200, width: 320, height: 480 },
  { text: 200, width: 640, height: 320 },
  { text: 100, width: 320, height: 200 },
];
const SENTENCE = 'Não foi possível enviar o pedido para a cozinha porque a internet caiu. Confira a sua conexão e tente de novo em alguns instantes, viu?';
const PARAGRAPH = `${SENTENCE} ${SENTENCE} Se continuar, chame o gerente da loja.`.slice(0, 300);
const LABELS = ['Tentar novamente', 'Abrir o pedido'];
const TALL_CASES = (['top', 'bottom'] as const).flatMap((edge) =>
  [SENTENCE, PARAGRAPH].flatMap((message) => [0, 1, 2].map((count) => ({ edge, message, count }))),
);

/** One case at a time, each a new toast; the button moves to the next. */
function OneByOne(): React.JSX.Element {
  const [at, setAt] = React.useState(0);
  const { edge, message, count } = TALL_CASES[at % TALL_CASES.length] as (typeof TALL_CASES)[number];
  return (
    <Box dataTestId="screen">
      <Button onClick={() => setAt(at + 1)}>Próximo</Button>
      <ToastLayer key={at} edge={edge}>
        <ToastLane>
          <ToastFrame onPause={noop} onResume={noop}>
            <ToastCard message={message} severity="error" actions={LABELS.slice(0, count).map((label) => ({ label }))} dismissible dismissLabel="Fechar aviso" onAction={onAction} onClose={onClose} />
          </ToastFrame>
        </ToastLane>
      </ToastLayer>
    </Box>
  );
}

/**
 * Makes `<body>` the screen the web layer is fixed to, and the story's own box
 * the one the native layer fills; gives back how to undo it.
 */
const screenOf = (body: HTMLElement): { set: (size: { width: number; height: number }) => void; undo: () => void } => {
  const before = body.getAttribute('style') ?? '';
  return {
    set: ({ width, height }) => {
      body.setAttribute('style', `margin:0;padding:0;box-sizing:border-box;transform:translateZ(0);width:${width}px;height:${height}px`);
      within(body).getByTestId('screen').style.height = `${height}px`;
    },
    undo: () => body.setAttribute('style', before),
  };
};

/** What holds a card's text and scrolls: the text's own box, or on native the `ScrollView` some views above it. */
const wordsOf = (text: HTMLElement): HTMLElement =>
  text.closest<HTMLElement>('[data-testid$="-words"]') ?? (text.parentElement as HTMLElement);

/** The buttons of `card` a finger cannot press: outside the screen, or under something. */
const outOfReach = (card: HTMLElement): string[] => {
  const { body } = card.ownerDocument;
  const frame = body.getBoundingClientRect();
  return within(card).getAllByRole('button').filter((button) => {
    const { left, right, top, bottom } = button.getBoundingClientRect();
    const inside = left >= frame.left && right <= frame.right && top >= frame.top && bottom <= frame.bottom;
    const hit = card.ownerDocument.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    return !inside || !button.contains(hit);
  }).map((button) => button.textContent || (button.getAttribute('aria-label') as string));
};

/** On a screen too short for the card, at twice the text, the sentence scrolls and every button is pressed where it stands. */
export const ButtonsStayOnAShortScreen: Story = {
  render: () => <OneByOne />,
  play: async ({ canvas, canvasElement }) => {
    const { body, documentElement: root } = canvasElement.ownerDocument;
    const page = within(body);
    const before = root.style.fontSize;
    const screen = screenOf(body);
    try {
      for (const size of SHORT_SCREENS) {
        await readAt(root, size.text);
        screen.set(size);
        let scrolled = 0;
        for (const { edge, message, count } of TALL_CASES) {
          const names = { size, edge, length: message.length, count };
          const card = page.getByTestId('toast');
          await expect(within(card).getAllByRole('button')).toHaveLength(count + 1);
          await waitFor(() => expect({ ...names, out: outOfReach(card) }).toEqual({ ...names, out: [] }));
          // A device measures the card after its first frame, so the screen is held once it settles.
          await waitFor(() => {
            const { top, bottom } = card.getBoundingClientRect();
            expect({ ...names, above: Math.min(top, 0), below: Math.max(bottom - size.height, 0) }).toEqual({ ...names, above: 0, below: 0 });
          });
          const text = within(card).getByTestId('toast-message');
          const words = wordsOf(text);
          await waitFor(() => expect(words.hasAttribute('tabindex')).toBe(text.offsetHeight > (words.parentElement as HTMLElement).clientHeight));
          if (words.hasAttribute('tabindex')) {
            await expect(words).toBe(within(card).getByRole('group', { name: message }));
            scrolled += 1;
            words.scrollTop = words.scrollHeight;
            const end = text.getBoundingClientRect().bottom;
            await expect(Math.round(end - words.getBoundingClientRect().bottom)).toBeLessThanOrEqual(1);
          }
          canvas.getByRole('button', { name: 'Próximo' }).click();
          await waitFor(() => expect(card.isConnected).toBe(false));
        }
        // A screen no card is too tall for would prove nothing.
        if (size.height === 200) await expect(scrolled).toBeGreaterThan(5);
      }
    } finally {
      screen.undo();
      root.style.fontSize = before;
    }
  },
};

/** The screen gets shorter under a toast and grows back: the sentence is a stop of the keyboard only in between. */
export const SentenceScrollsOnlyWhileTheScreenIsShort: Story = {
  render: () => <OneByOne />,
  play: async ({ canvasElement }) => {
    const { body } = canvasElement.ownerDocument;
    const page = within(body);
    const screen = screenOf(body);
    const card = page.getByTestId('toast');
    const words = wordsOf(page.getByTestId('toast-message'));
    try {
      screen.set({ width: 320, height: 800 });
      const whole = card.getBoundingClientRect().height;
      await expect(words).not.toHaveAttribute('tabindex');

      screen.set({ width: 320, height: 120 });
      await waitFor(() => expect(words).toHaveAttribute('tabindex', '0'));
      await expect(card.getBoundingClientRect().bottom).toBeLessThanOrEqual(120);
      await expect(within(card).getByRole('group', { name: SENTENCE })).toBe(words);
      await userEvent.tab();
      await userEvent.tab();
      await expect(words).toHaveFocus();
      await expect(getComputedStyle(words).outlineStyle).not.toBe('none');

      screen.set({ width: 320, height: 800 });
      await waitFor(() => expect(words).not.toHaveAttribute('tabindex'));
      await expect(card.getBoundingClientRect().height).toBeCloseTo(whole, 2);
    } finally {
      screen.undo();
    }
  },
};

const STACK = [PARAGRAPH, SENTENCE, PARAGRAPH];

/** Three toasts share a short screen: the sentences give way and no card loses a button, at either edge. */
export const StackedToastsKeepTheirButtons: Story = {
  render: () => (
    <Box dataTestId="screen">
      {(['top', 'bottom'] as const).map((edge) => (
        <ToastLayer key={edge} edge={edge} testId={edge}>
          <ToastLane>
            {STACK.map((message, index) => (
              <ToastFrame key={index} onPause={noop} onResume={noop}>
                <ToastCard testId={`${edge}-${index}`} message={message} severity="error" actions={[{ label: 'Desfazer' }]} dismissible dismissLabel="Fechar aviso" onAction={onAction} onClose={onClose} />
              </ToastFrame>
            ))}
          </ToastLane>
        </ToastLayer>
      ))}
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const { body, documentElement: root } = canvasElement.ownerDocument;
    const page = within(body);
    const before = root.style.fontSize;
    const screen = screenOf(body);
    const show = (edge: 'top' | 'bottom') => {
      (['top', 'bottom'] as const).forEach((other) => { page.getByTestId(other).style.display = other === edge ? '' : 'none'; });
      return STACK.map((_, index) => page.getByTestId(`${edge}-${index}`));
    };
    try {
      screen.set({ width: 320, height: 480 });
      for (const edge of ['top', 'bottom'] as const) {
        const cards = show(edge);
        await waitFor(() => expect({ edge, out: cards.map(outOfReach) }).toEqual({ edge, out: [[], [], []] }));
      }
      // At twice the text three floors are taller than the screen: the newest, nearest its edge, stays whole.
      await readAt(root, 200);
      for (const [edge, newest] of [['top', 0], ['bottom', 2]] as const) {
        const card = show(edge)[newest] as HTMLElement;
        await waitFor(() => expect({ edge, out: outOfReach(card) }).toEqual({ edge, out: [] }));
      }
    } finally {
      screen.undo();
      root.style.fontSize = before;
    }
  },
};

/** Over the button's own colour: its edge is the card's ink, and so is the ring the keyboard's focus draws. */
export const AButtonIsEdgedAndRingedInTheInk: Story = {
  // The web card's own rule: a native outline keeps its colour, held at 3:1 (`Button.label-ink.native.test.ts`).
  tags: ['native-skip'],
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
