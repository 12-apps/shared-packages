import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import type { SonnerType } from './Sonner.base';
import { SONNER } from './Sonner.metrics';
import { SonnerProvider, useSonner } from './Sonner.native';
import type { SonnerProps } from './Sonner.types.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/**
 * Toasts over a screen, with the provider where a host writes it: in the root
 * view. They have no time limit, so what is drawn does not depend on when it is
 * looked at.
 */
interface Raised extends Partial<SonnerProps> {
  title: string;
  type?: SonnerType;
}
interface ScreenProps {
  toasts: Raised[];
  insets: { top: number; right: number; bottom: number; left: number };
  /** The screen's height; the window's when left out. */
  height?: number;
}

const PORTRAIT = { top: 47, right: 0, bottom: 34, left: 0 };
const LANDSCAPE = { top: 0, right: 47, bottom: 21, left: 47 };

const pay = fn();
const retry = fn();

function Page({ toasts }: { toasts: Raised[] }): React.JSX.Element {
  const theme = useUiTheme();
  const api = useSonner();
  React.useEffect(() => {
    toasts.forEach(({ title, type = 'default', ...options }) => {
      api[type === 'default' ? 'toast' : type](title, { persistent: true, ...options });
    });
  }, [toasts, api]);

  const ink = { color: theme.palette.text.primary, fontFamily: theme.typography.fontFamily };
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      {Array.from({ length: 24 }, (_, row) => (
        <Text key={row} style={ink}>{`Mesa ${row + 1} · R$ 48,00`}</Text>
      ))}
      <Pressable role="button" aria-label="Pagar no fim" onPress={pay} style={{ padding: 16 }}>
        <Text style={ink}>Pagar</Text>
      </Pressable>
    </ScrollView>
  );
}

function SonnerScreen({ toasts, insets, height }: ScreenProps): React.JSX.Element {
  const theme = useUiTheme();
  const viewport = useWindowDimensions();
  return (
    <SafeAreaInsetsContext.Provider value={insets}>
      <View testID="screen" style={{ height: height ?? viewport.height, backgroundColor: theme.palette.background.default }}>
        <SonnerProvider dismissLabel="Fechar aviso" hiddenCountLabel={(count) => `Mais ${count}`}>
          <Page toasts={toasts} />
        </SonnerProvider>
      </View>
    </SafeAreaInsetsContext.Provider>
  );
}

const meta: Meta<typeof SonnerScreen> = {
  title: 'Feedback/Sonner/Native',
  component: SonnerScreen,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:Sonner'],
  args: { insets: PORTRAIT },
};

export default meta;
type Story = StoryObj<typeof meta>;

const LONG = 'Não foi possível salvar as alterações do cardápio porque a conexão com a internet caiu';

const toastsIn = (canvasElement: HTMLElement): HTMLElement[] =>
  within(canvasElement).getAllByTestId(/^sonner-\d+$/);

/** A raised toast slides in from outside the screen: its place is where the slide ends, with no offset left. */
async function expectSettled(canvasElement: HTMLElement, count: number): Promise<void> {
  await waitFor(async () => {
    const items = within(canvasElement).getAllByTestId(/-item$/);
    await expect(items).toHaveLength(count);
    for (const item of items) {
      await expect(new DOMMatrixReadOnly(getComputedStyle(item).transform).isIdentity).toBe(true);
    }
  });
}

/** Every toast, and each button in it, comes to rest inside the screen and clear of its insets. */
async function expectInside(canvasElement: HTMLElement, { insets, toasts }: ScreenProps): Promise<void> {
  await expectSettled(canvasElement, toasts.length);
  const screen = within(canvasElement).getByTestId('screen').getBoundingClientRect();
  for (const toast of toastsIn(canvasElement)) {
    const boxes = [toast, ...within(toast).queryAllByRole('button')].map((part) => part.getBoundingClientRect());
    for (const box of boxes) {
      await expect(box.left).toBeGreaterThanOrEqual(screen.left + insets.left);
      await expect(box.right).toBeLessThanOrEqual(screen.right - insets.right);
      await expect(box.top).toBeGreaterThanOrEqual(screen.top + insets.top);
      await expect(box.bottom).toBeLessThanOrEqual(screen.bottom - insets.bottom);
    }
  }
}

/** Three stacked, the last with no button of its own asked for: it has no limit, so it has one. */
export const ThreeStacked: Story = {
  args: {
    toasts: [
      { title: 'Pedido enviado para a cozinha', type: 'success' },
      { title: 'Estoque baixo', description: 'Restam 3 unidades de Coca-Cola 2 L', type: 'warning' },
      { title: 'Sem conexão', type: 'error', closable: false },
    ],
  },
  play: async ({ canvasElement, args }) => {
    await expectInside(canvasElement, args);
    await expect(within(canvasElement).getAllByRole('button', { name: 'Fechar aviso' })).toHaveLength(3);
  },
};

/** The rest of the kinds. */
export const InfoLoadingDefault: Story = {
  args: {
    toasts: [
      { title: 'Nova versão disponível', type: 'info' },
      { title: 'Enviando o cardápio', type: 'loading' },
      { title: 'Mesa 4 pediu a conta' },
    ],
  },
  play: async ({ canvasElement, args }) => expectInside(canvasElement, args),
};

export const GlassAndMinimal: Story = {
  args: {
    toasts: [
      { title: 'Cópia do pedido', description: 'Guardada neste aparelho', variant: 'glass' },
      { title: 'Turno aberto', description: 'Desde as 18h', variant: 'minimal' },
    ],
  },
  play: async ({ canvasElement, args }) => expectInside(canvasElement, args),
};

export const LongMessageWithActions: Story = {
  args: {
    toasts: [
      {
        title: LONG,
        description: 'Confira a rede do salão e tente de novo',
        type: 'error',
        action: { label: 'Tentar novamente', onClick: retry },
        cancel: { label: 'Descartar alterações', onClick: fn() },
      },
    ],
  },
  play: async ({ canvasElement, args }) => {
    retry.mockClear();
    await expectInside(canvasElement, args);
    const icon = canvasElement.querySelector('[data-testid="sonner-1"] svg');
    await expect(icon?.getBoundingClientRect().width).toBe(SONNER.icon); // the text does not squeeze it
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Tentar novamente' }));
    await expect(retry).toHaveBeenCalledTimes(1);
  },
};

/** Labels longer than a phone's toast, and than the widest one: they wrap, whole and inside their button. */
export const LongLabels: Story = {
  args: {
    toasts: [
      {
        title: 'Sem conexão',
        type: 'error',
        action: { label: 'Abrir configurações de rede', onClick: retry },
        cancel: { label: 'Continuar sem conexão até a internet voltar e enviar depois', onClick: fn() },
      },
    ],
  },
  play: async ({ canvasElement, args }) => {
    await expectInside(canvasElement, args);
    for (const button of within(canvasElement).getAllByTestId(/-(action|cancel)$/)) {
      const words = document.createRange();
      words.selectNodeContents(button);
      const label = button.firstElementChild as HTMLElement;
      await expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth); // cut text is wider than its box
      const [text, box] = [words.getBoundingClientRect(), button.getBoundingClientRect()];
      await expect([text.left >= box.left, text.right <= box.right]).toEqual([true, true]);
      await expect([text.top >= box.top, text.bottom <= box.bottom]).toEqual([true, true]);
    }
  },
};

/** Seven raised: the five newest, and how many wait. Sending one away brings the next back. */
export const FiveAndTwoMore: Story = {
  args: { toasts: ['Um', 'Dois', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete'].map((title) => ({ title })) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expectSettled(canvasElement, 5);
    await expect(canvas.getByText('Mais 2')).toBeInTheDocument();
    await expect(canvas.queryByText('Dois')).toBeNull();
    await userEvent.click(canvas.getByTestId('sonner-7-close'));
    await expect(canvas.getByText('Dois')).toBeInTheDocument();
    await expect(canvas.getByText('Mais 1')).toBeInTheDocument();
  },
};

/** The layer covers the screen and takes no press that is not on a toast. */
export const PressesReachTheScreen: Story = {
  args: { toasts: [{ title: 'Item removido' }] },
  play: async ({ canvasElement }) => {
    pay.mockClear();
    const canvas = within(canvasElement);
    await expectSettled(canvasElement, 1);
    const button = canvas.getByRole('button', { name: 'Pagar no fim' });
    button.scrollIntoView();
    const box = button.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    await expect(button.contains(hit)).toBe(true);
    await userEvent.click(button);
    await expect(pay).toHaveBeenCalledTimes(1);
    await userEvent.click(canvas.getByRole('button', { name: 'Fechar aviso' }));
    await expect(canvas.queryByRole('status')).toBeNull();
  },
};

/** A phone on its side: the notch is at the left and the right. */
export const LandscapeInsets: Story = {
  args: { insets: LANDSCAPE, toasts: [{ title: LONG, type: 'warning' }] },
  play: async ({ canvasElement, args }) => expectInside(canvasElement, args),
};

/** More toast than screen: they scroll between the insets, and the newest is in view. */
export const TallerThanTheScreen: Story = {
  args: {
    height: 480, // what a keyboard leaves of a phone
    toasts: ['1', '2', '3', '4', '5'].map((count) => ({ title: `Aviso ${count}`, description: LONG })),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expectSettled(canvasElement, 5);
    const list = canvas.getByTestId('sonner-scroll');
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
    await waitFor(async () => {
      const newest = canvas.getByTestId('sonner-5').getBoundingClientRect();
      await expect(newest.bottom).toBeLessThanOrEqual(list.getBoundingClientRect().bottom);
    });
  },
};
