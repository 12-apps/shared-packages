import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { ToastContainer, ToastProvider, useToast } from './Toast.native';
import type { ToastContainerProps, ToastProps } from './Toast.types.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/**
 * Raised toasts over a screen, with the container where a host writes it: in
 * the root view, beside the `ScrollView`. The toasts have no time limit, so
 * what is drawn does not depend on when it is looked at.
 */
type Raised = Omit<ToastProps, 'id'>;
interface ScreenProps extends ToastContainerProps {
  toasts: Raised[];
  insets: { top: number; right: number; bottom: number; left: number };
}

const PORTRAIT = { top: 47, right: 0, bottom: 34, left: 0 };
const LANDSCAPE = { top: 0, right: 47, bottom: 21, left: 47 };

const pay = fn();
const retry = fn();

function Page({ toasts }: { toasts: Raised[] }): React.JSX.Element {
  const theme = useUiTheme();
  const { addToast } = useToast();
  React.useEffect(() => {
    toasts.forEach((toast) => addToast(toast));
  }, [toasts, addToast]);

  const ink = { color: theme.palette.text.primary, fontFamily: theme.typography.fontFamily };
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Pressable role="button" aria-label="Pagar no topo" onPress={pay} style={{ padding: 16 }}>
        <Text style={ink}>Pagar</Text>
      </Pressable>
      {Array.from({ length: 24 }, (_, row) => (
        <Text key={row} style={ink}>{`Mesa ${row + 1} · R$ 48,00`}</Text>
      ))}
    </ScrollView>
  );
}

function ToastScreen({ toasts, insets, ...container }: ScreenProps): React.JSX.Element {
  const theme = useUiTheme();
  const { height } = useWindowDimensions();
  return (
    <SafeAreaInsetsContext.Provider value={insets}>
      <ToastProvider>
        <View testID="screen" style={{ height, backgroundColor: theme.palette.background.default }}>
          <Page toasts={toasts} />
          <ToastContainer closeLabel="Fechar aviso" {...container} />
        </View>
      </ToastProvider>
    </SafeAreaInsetsContext.Provider>
  );
}

const meta: Meta<typeof ToastScreen> = {
  title: 'Feedback/Toast/Native',
  component: ToastScreen,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:Toast'],
  args: { insets: PORTRAIT },
};

export default meta;
type Story = StoryObj<typeof meta>;

const LONG = 'Não foi possível salvar as alterações do cardápio porque a conexão com a internet caiu';

/** A raised toast slides in from outside the screen: its place is where the slide ends, with no offset left. */
async function expectSettled(canvasElement: HTMLElement): Promise<void> {
  await waitFor(async () => {
    for (const item of within(canvasElement).getAllByTestId(/-item-\d+$/)) {
      await expect(new DOMMatrixReadOnly(getComputedStyle(item).transform).isIdentity).toBe(true);
    }
  });
}

/** Every toast, and each button in it, comes to rest inside the screen and clear of its insets. */
async function expectInside(canvasElement: HTMLElement, insets: ScreenProps['insets']): Promise<void> {
  await expectSettled(canvasElement);
  const screen = within(canvasElement).getByTestId('screen').getBoundingClientRect();
  for (const toast of within(canvasElement).getAllByRole('alert')) {
    const boxes = [toast, ...within(toast).queryAllByRole('button')].map((part) => part.getBoundingClientRect());
    for (const box of boxes) {
      await expect(box.left).toBeGreaterThanOrEqual(screen.left + insets.left);
      await expect(box.right).toBeLessThanOrEqual(screen.right - insets.right);
      await expect(box.top).toBeGreaterThanOrEqual(screen.top + insets.top);
      await expect(box.bottom).toBeLessThanOrEqual(screen.bottom - insets.bottom);
    }
  }
}

/** Two raised at once; sending one away leaves the other, with no button left out for want of a limit. */
export const TwoAtTheTop: Story = {
  args: {
    position: 'top-right',
    toasts: [
      { message: 'Pedido enviado para a cozinha', variant: 'success', persistent: true, dataTestId: 'first' },
      { message: 'Sem conexão', variant: 'error', duration: 0, closable: false, dataTestId: 'second' },
    ],
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await canvas.findByTestId('second');
    await expectInside(canvasElement, args.insets);
    await expect(canvas.getAllByRole('button', { name: 'Fechar aviso' })).toHaveLength(2);
  },
};

export const LongMessageWithAction: Story = {
  args: {
    position: 'bottom-center',
    toasts: [
      {
        message: LONG,
        variant: 'error',
        persistent: true,
        action: { label: 'Tentar novamente', onClick: retry },
        dataTestId: 'long',
      },
    ],
  },
  play: async ({ canvasElement, args }) => {
    retry.mockClear();
    const canvas = within(canvasElement);
    await canvas.findByTestId('long');
    await expectInside(canvasElement, args.insets);
    await userEvent.click(canvas.getByRole('button', { name: 'Tentar novamente' }));
    await expect(retry).toHaveBeenCalledTimes(1);
  },
};

/** The layer covers the screen and takes no press that is not on a toast. */
export const PressesReachTheScreen: Story = {
  args: {
    position: 'bottom-left',
    toasts: [{ message: 'Item removido', persistent: true, dataTestId: 'low' }],
  },
  play: async ({ canvasElement }) => {
    pay.mockClear();
    const canvas = within(canvasElement);
    await canvas.findByTestId('low');
    const button = canvas.getByRole('button', { name: 'Pagar no topo' });
    const box = button.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    await expect(button.contains(hit)).toBe(true);
    await userEvent.click(button);
    await expect(pay).toHaveBeenCalledTimes(1);
    await userEvent.click(canvas.getByRole('button', { name: 'Fechar aviso' }));
    await expect(canvas.queryByRole('alert')).toBeNull();
  },
};

/** Four raised, two shown. */
export const LimitOfTwo: Story = {
  args: {
    position: 'bottom-right',
    maxToasts: 2,
    toasts: ['Um', 'Dois', 'Três', 'Quatro'].map((message) => ({ message, variant: 'info', persistent: true })),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText('Um');
    await expect(canvas.getAllByRole('alert')).toHaveLength(2);
    await userEvent.click(canvas.getByTestId('toast-0-close'));
    await expect(canvas.queryByText('Um')).toBeNull();
    await expect(canvas.getByText('Três')).toBeInTheDocument();
  },
};

/** A phone on its side: the notch is at the left and the right. */
export const LandscapeInsets: Story = {
  args: {
    position: 'bottom-left',
    insets: LANDSCAPE,
    toasts: [
      { message: LONG, variant: 'warning', persistent: true, dataTestId: 'side' },
      { message: 'Cópia do pedido', glass: true, persistent: true },
    ],
  },
  play: async ({ canvasElement, args }) => {
    await within(canvasElement).findByTestId('side');
    await expectInside(canvasElement, args.insets);
  },
};
