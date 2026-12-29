import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, fireEvent, fn, userEvent, waitFor, within } from 'storybook/test';

import { ToastCard, ToastSurface } from './ToastCard';
import { ToastFrame, ToastLane, ToastLayer, ToastSlot, ToastSlotContent } from './ToastLayer';
import type { ToastSlotHandle } from './ToastLayer.types';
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
  Math.max(...within(card).getAllByRole('button').map((element) => element.scrollWidth - element.clientWidth));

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

const SENTENCE = 'Não foi possível enviar o pedido para a cozinha porque a internet caiu. Confira a sua conexão e tente de novo em alguns instantes, viu?';
const PARAGRAPH = `${SENTENCE} ${SENTENCE} Se continuar, chame o gerente da loja.`.slice(0, 300);
const LABELS = ['Tentar novamente', 'Abrir o pedido'];
const CASES = (['top', 'bottom'] as const).flatMap((edge) =>
  [SENTENCE, PARAGRAPH].flatMap((message) => [0, 1, 2].map((count) => ({ edge, message, count }))),
);

/** One case at a time, each a new toast; the button moves to the next. */
function OneByOne(): React.JSX.Element {
  const [at, setAt] = React.useState(0);
  const { edge, message, count } = CASES[at % CASES.length] as (typeof CASES)[number];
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

/** What holds a card's text and scrolls: the text's own box, or on native the `ScrollView` some views above it. */
const wordsOf = (text: HTMLElement): HTMLElement =>
  text.closest<HTMLElement>('[data-testid$="-words"]') ?? (text.parentElement as HTMLElement);

/** The buttons of `card` a finger cannot press: outside a screen of `size`, or under something. */
const outOfReach = (card: HTMLElement, size: { width: number; height: number }): string[] =>
  within(card).getAllByRole('button').filter((button) => {
    const { left, right, top, bottom } = button.getBoundingClientRect();
    const inside = left >= 0 && right <= size.width && top >= 0 && bottom <= size.height;
    return !inside || !button.contains(card.ownerDocument.elementFromPoint((left + right) / 2, (top + bottom) / 2));
  }).map((button) => button.textContent || (button.getAttribute('aria-label') as string));

/** A screen of `width` x `height`, read at `text` percent; `scrolls`: whether the messages are too tall for it. */
const shortScreen = (width: number, height: number, text: number, scrolls: boolean): Story => ({
  parameters: { realWindow: { width, height }, viewport: { options: { short: { name: 'Short', styles: { width: `${width}px`, height: `${height}px` } } } } },
  globals: { viewport: { value: 'short' } },
  render: () => <OneByOne />,
  play: async ({ canvas, canvasElement }) => {
    const { body, documentElement: root } = canvasElement.ownerDocument;
    const before = root.style.fontSize;
    await expect({ width: window.innerWidth, height: window.innerHeight }).toEqual({ width, height });
    // The native layer fills the box it is written in, the web one the window.
    canvas.getByTestId('screen').style.height = `${height}px`;
    try {
      await readAt(root, text);
      for (const { edge, message, count } of CASES) {
        const names = { edge, length: message.length, count };
        const card = within(body).getByTestId('toast');
        await expect(within(card).getAllByRole('button')).toHaveLength(count + 1);
        await waitFor(() => expect({ ...names, out: outOfReach(card, { width, height }) }).toEqual({ ...names, out: [] }));
        const element = wordsOf(within(card).getByTestId('toast-message'));
        // Native hears of the screen's size after the first drawing.
        await waitFor(() => {
          const { top, bottom } = card.getBoundingClientRect();
          return expect({ ...names, above: Math.min(top, 0), below: Math.max(bottom - height, 0), scrolls: element.scrollHeight > element.clientHeight }).toEqual({ ...names, above: 0, below: 0, scrolls });
        });
        await waitFor(() => expect(element.hasAttribute('tabindex')).toBe(scrolls));
        await waitFor(() => expect(within(card).queryByRole('group', { name: message })).toBe(scrolls ? element : null));
        // Fired, not pressed: the toast stands over it.
        await fireEvent.click(canvas.getByRole('button', { name: 'Próximo' }));
        await waitFor(() => expect(card.isConnected).toBe(false));
      }
    } finally {
      root.style.fontSize = before;
    }
  },
});

/** On a screen too short for the card, at twice the text, the sentence scrolls and every button is pressed where it stands. */
export const ButtonsStayOnAShortScreen: Story = {
  ...shortScreen(320, 480, 200, true),
  // Only the web's text follows the page's text size. Written here: Storybook reads a tag off the export alone.
  tags: ['native-skip'],
};

/** The same on a phone on its side. */
export const ButtonsStayOnALowScreen: Story = {
  ...shortScreen(640, 320, 200, true),
  // As above: the page's text size is the web's alone.
  tags: ['native-skip'],
};

/** A screen shorter still, at the ordinary text size: the native card is held to the same rule. */
export const ButtonsStayOnATinyScreen: Story = shortScreen(320, 180, 100, true);

/** With room for it, a message is drawn whole and is no stop of the keyboard. */
export const AMessageThatFitsDoesNotScroll: Story = shortScreen(390, 800, 100, false);

const NOTICE = 150;

/** A card alone in the lane, then alone in the slot, then two, under a notice the host lowers the column for. */
function UnderANotice(): React.JSX.Element {
  const [at, setAt] = React.useState(0);
  const [slot, setSlot] = React.useState<ToastSlotHandle | null>(null);
  const own = (testId: string): React.JSX.Element => (
    <ToastFrame onPause={noop} onResume={noop}>
      <ToastCard testId={testId} message={SENTENCE} severity="error" actions={[{ label: 'Tentar novamente' }]} dismissible dismissLabel="Fechar aviso" onAction={onAction} onClose={onClose} />
    </ToastFrame>
  );
  return (
    <>
      <style>{`body [data-ui-toast-column=""] { top: ${NOTICE + 12}px }`}</style>
      <Button onClick={() => setAt(at + 1)}>Próximo</Button>
      <ToastLayer>
        <ToastLane>
          {at !== 1 && own('first')}
          {at === 2 && own('second')}
        </ToastLane>
        <ToastSlot onReady={setSlot} testId="slot" />
      </ToastLayer>
      {at === 1 && slot && <ToastSlotContent into={slot}>{own('own')}</ToastSlotContent>}
    </>
  );
}

/** A host's notice pushes the column down: a card alone still has its buttons on the screen; in a pile the newest stays whole. */
export const ALoneCardStaysOnTheScreenUnderANotice: Story = {
  // The host lowers the web's column by CSS; a device's has no such rule.
  tags: ['native-skip'],
  parameters: { realWindow: { width: 320, height: 300 }, viewport: { options: { short: { name: 'Short', styles: { width: '320px', height: '300px' } } } } },
  globals: { viewport: { value: 'short' } },
  render: () => <UnderANotice />,
  play: async ({ canvas, canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    const size = { width: 320, height: 300 };
    await expect({ width: window.innerWidth, height: window.innerHeight }).toEqual(size);
    const next = () => fireEvent.click(canvas.getByRole('button', { name: 'Próximo' }));
    const lone = async (testId: string): Promise<void> => {
      const card = await page.findByTestId(testId);
      await waitFor(() => expect({ testId, out: outOfReach(card, size) }).toEqual({ testId, out: [] }));
      await waitFor(() => expect(card.getBoundingClientRect().top).toBeLessThan(NOTICE));
    };
    await lone('first');
    await next();
    await lone('own');
    await next();
    await waitFor(() => expect(Math.round(page.getByTestId('first').getBoundingClientRect().top)).toBe(NOTICE + 12));
    await expect(page.getByTestId('second')).toBeInTheDocument();
  },
};

const CARD = <ToastSurface>um <b>aviso</b> <i>longo</i></ToastSurface>;
const ALONE: Record<string, React.ReactNode> = {
  'one card': CARD,
  'one card in several wrappers': <div><div>{CARD}</div></div>,
  'one card between empty regions': <div><p role="status" />{CARD}<p role="alert" /></div>,
};
const PILES: Record<string, React.ReactNode> = {
  'cards side by side': <>{CARD}{CARD}</>,
  'several cards in one child': <div>{CARD}{CARD}</div>,
  'two cards with an empty region between them': <div>{CARD}<p role="status" />{CARD}</div>,
  'cards each in a wrapper, in one child': <div><div>{CARD}</div><div>{CARD}</div></div>,
  'cards at two depths of one child': <div><div><div>{CARD}</div></div>{CARD}</div>,
  "a host's own body, no card, in one child": <div><p>um</p><p>dois</p></div>,
};

/** A column with `inLane` in its lane and `inSlot` in its slot. */
function Column({ testId, inLane, inSlot }: { testId: string; inLane?: React.ReactNode; inSlot?: React.ReactNode }): React.JSX.Element {
  const [slot, setSlot] = React.useState<ToastSlotHandle | null>(null);
  return (
    <>
      <ToastLayer testId={testId}><ToastLane>{inLane}</ToastLane><ToastSlot onReady={setSlot} /></ToastLayer>
      {slot && <ToastSlotContent into={slot}>{inSlot}</ToastSlotContent>}
    </>
  );
}

/** Every shape in a lane and in a slot of its own, and one card in each of the two. */
const EVERY_SHAPE = (
  <>
    {Object.entries({ ...ALONE, ...PILES }).map(([shape, cards]) => (
      <React.Fragment key={shape}>
        <Column testId={`lane: ${shape}`} inLane={cards} />
        <Column testId={`slot: ${shape}`} inSlot={cards} />
      </React.Fragment>
    ))}
    <Column testId="both" inLane={CARD} inSlot={CARD} />
  </>
);

/** The lane or the slot of a column, and what it holds. */
function placeIn(canvasElement: HTMLElement, testId: string, part: 'lane' | 'slot'): Record<'column' | 'box' | 'child', DOMRect> {
  const column = within(canvasElement.ownerDocument.body).getByTestId(testId);
  const box = column.children[part === 'lane' ? 0 : 1]!;
  return { column: column.getBoundingClientRect(), box: box.getBoundingClientRect(), child: box.firstElementChild!.getBoundingClientRect() };
}

/** Which edge of a card stays in a column too short for it. Measured, as browsers spell the computed keywords differently. */
function edgeKept(canvasElement: HTMLElement, testId: string, part: 'lane' | 'slot'): string {
  const { column, box, child } = placeIn(canvasElement, testId, part);
  if (child.height <= column.height) return `none: ${child.height} fits in ${column.height}`;
  if (Math.abs(child.top - box.top) < 1 && child.top > column.top - 1) return 'top';
  return child.top < box.top && child.bottom < column.bottom + 1 ? 'bottom' : 'neither';
}

/** Which columns hold a card alone, whatever the host nests its cards in. Here, as jsdom reads no `:has()` of this depth. */
export const OnlyACardAloneIsHeldByItsBottom: Story = {
  // The rule is the web column's own.
  tags: ['native-skip'],
  render: () => (
    <>
      <style>{`body [data-ui-toast-column=""] { top: calc(100vh - 32px) }`}</style>
      {EVERY_SHAPE}
    </>
  ),
  play: async ({ canvasElement }) => {
    const keeps = (testId: string, part: 'lane' | 'slot', edge: string): Promise<void> =>
      waitFor(() => expect({ testId, part, edge: edgeKept(canvasElement, testId, part) }).toEqual({ testId, part, edge }));
    for (const [shapes, edge] of [[ALONE, 'bottom'], [PILES, 'top']] as const) {
      for (const shape of Object.keys(shapes)) {
        await keeps(`lane: ${shape}`, 'lane', edge);
        await keeps(`slot: ${shape}`, 'slot', edge);
      }
    }
    await keeps('both', 'lane', 'top');
    await keeps('both', 'slot', 'top');
    // Each card at its own top is not enough: a lane shorter than its card lets the slot's card stand over it.
    await waitFor(() => {
      const [lane, slot] = [placeIn(canvasElement, 'both', 'lane'), placeIn(canvasElement, 'both', 'slot')];
      return expect({ over: Math.max(0, lane.child.bottom - slot.child.top) }).toEqual({ over: 0 });
    });
  },
};

/** With room for it, a card alone in the slot stands at the slot's top, once it has come in. */
export const ACardAloneThatFitsStandsAtTheTop: Story = {
  // As above: the web column's own rule.
  tags: ['native-skip'],
  render: () => EVERY_SHAPE,
  play: async ({ canvasElement }) => {
    for (const shape of Object.keys(ALONE)) {
      await waitFor(() => {
        const { box, child } = placeIn(canvasElement, `slot: ${shape}`, 'slot');
        return expect({ shape, top: child.top, fits: child.height < box.height }).toEqual({ shape, top: box.top, fits: true });
      });
    }
  },
};

const PILE = Array.from({ length: 10 }, (_, at) => `pile-${at}`);

/** One child of the slot that holds a whole pile, newest first: how a host draws its own list. */
function PileInOneChild({ wrapped }: { wrapped: boolean }): React.JSX.Element {
  const [slot, setSlot] = React.useState<ToastSlotHandle | null>(null);
  return (
    <>
      <ToastLayer>
        <ToastLane />
        <ToastSlot onReady={setSlot} testId="slot" />
      </ToastLayer>
      {slot && (
        <ToastSlotContent into={slot}>
          <Box direction="column" gap={0.5} shrink={0}>
            {PILE.map((testId) => {
              const card = <ToastCard key={testId} testId={testId} message="Este item acabou de esgotar." severity="error" actions={[]} dismissible dismissLabel="Fechar aviso" onAction={onAction} onClose={onClose} />;
              return wrapped ? <Box key={testId}>{card}</Box> : card;
            })}
          </Box>
        </ToastSlotContent>
      )}
    </>
  );
}

/** Several cards in one child, taller than the screen: the newest stays at the top of the column, its close button in reach. */
const pileInOneChild = (wrapped: boolean): Story => ({
  // Only the web's text follows the page's text size, and only its column has the rule for a card alone.
  tags: ['native-skip'],
  parameters: { realWindow: { width: 320, height: 480 }, viewport: { options: { short: { name: 'Short', styles: { width: '320px', height: '480px' } } } } },
  globals: { viewport: { value: 'short' } },
  render: () => <PileInOneChild wrapped={wrapped} />,
  play: async ({ canvasElement }) => {
    const { body, documentElement: root } = canvasElement.ownerDocument;
    const page = within(body);
    const size = { width: 320, height: 480 };
    const before = root.style.fontSize;
    await expect({ width: window.innerWidth, height: window.innerHeight }).toEqual(size);
    try {
      for (const text of [100, 200]) {
        await readAt(root, text);
        const newest = await page.findByTestId('pile-0');
        const at = (element: HTMLElement): number => Math.round(element.getBoundingClientRect().top);
        await waitFor(() => expect(page.getByTestId('pile-9').getBoundingClientRect().bottom - at(newest)).toBeGreaterThan(size.height));
        await waitFor(() => expect({ text, top: at(newest) }).toEqual({ text, top: at(page.getByTestId('slot')) }));
        await waitFor(() => expect({ text, out: outOfReach(newest, size) }).toEqual({ text, out: [] }));
      }
    } finally {
      root.style.fontSize = before;
    }
  },
});

export const SeveralCardsInOneChildKeepTheNewest: Story = {
  ...pileInOneChild(false),
  tags: ['native-skip'],
};

/** The same with each card in a wrapper of its own. */
export const WrappedCardsInOneChildKeepTheNewest: Story = {
  ...pileInOneChild(true),
  tags: ['native-skip'],
};

const PLACES = ['start', 'center', 'end'] as const;

/** Under a card as wide as the column, or alone in it: a surface is as wide as its content and stands where it asks. */
export const ASurfaceStandsWhereItAsks: Story = {
  render: () => (
    <Box p={2} gap={2} direction="column">
      {PLACES.map((place) => (
        <React.Fragment key={place}>
          <Box dataTestId={`alone-${place}`} direction="column">
            <ToastSurface testId={`alone-${place}-surface`} alignSelf={place}><Box p={1}>mais</Box></ToastSurface>
          </Box>
          <Box dataTestId={`pile-${place}`} direction="column" gap={0.5}>
            <ToastSurface testId={`pile-${place}-card`}><Box p={1}>aviso</Box></ToastSurface>
            <ToastSurface testId={`pile-${place}-surface`} alignSelf={place}><Box p={1}>mais</Box></ToastSurface>
          </Box>
        </React.Fragment>
      ))}
    </Box>
  ),
  play: async ({ canvas }) => {
    const box = (testId: string): DOMRect => canvas.getByTestId(testId).getBoundingClientRect();
    for (const shape of ['alone', 'pile']) {
      for (const place of PLACES) {
        const name = `${shape}-${place}`;
        await waitFor(() => {
          const column = box(name);
          const surface = box(`${name}-surface`);
          const [before, after] = [surface.left - column.left, column.right - surface.right];
          const stands = before < 1 ? 'start' : after < 1 ? 'end' : Math.abs(before - after) < 1 ? 'center' : 'nowhere';
          return expect({ name, narrow: surface.width < column.width / 2, stands }).toEqual({ name, narrow: true, stands: place });
        });
      }
    }
    // With no place asked, the column's whole width.
    await expect(box('pile-start-card').width).toBeCloseTo(box('pile-start').width, 0);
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
