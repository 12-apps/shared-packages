import { act, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, BackHandler, Platform, Pressable, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Toast, ToastContainer, ToastProvider, useToast } from './index.native';
import type { ToastContextType, ToastProps } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    Platform: { ...actual.Platform, get OS() { return actual.Platform.OS; } },
  };
});

const LONG = 'Não foi possível salvar as alterações do cardápio porque a conexão com a internet caiu';

/** Hands the provider's api to the test, the way a screen reaches it. */
function setup(container: React.ComponentProps<typeof ToastContainer> = {}, page: React.ReactNode = null): {
  api: () => ToastContextType;
  unmount: () => void;
} {
  const held: { api?: ToastContextType } = {};
  function Screen(): null {
    const api = useToast();
    React.useEffect(() => {
      held.api = api;
    }, [api]);
    return null;
  }
  const { unmount } = render(
    <ToastProvider>
      <Screen />
      {page}
      <ToastContainer {...container} />
    </ToastProvider>,
  );
  return { api: () => held.api as ToastContextType, unmount };
}

const raise = (api: () => ToastContextType, toast: Omit<ToastProps, 'id'>): string => {
  const ids: string[] = [];
  act(() => {
    ids.push(api().addToast(toast));
  });
  return ids.join();
};
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  const held: { resolve?: (value: T) => void } = {};
  const promise = new Promise<T>((resolve) => {
    held.resolve = resolve;
  });
  return { promise, resolve: (value) => held.resolve?.(value) };
}
const advance = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const messages = (): string[] => screen.queryAllByRole('alert').map((toast) => toast.textContent ?? '');

describe('Toast on its own (native)', () => {
  it('is drawn in place with exactly its props: closable={false} has no close button', () => {
    render(<Toast message={LONG} variant="error" closable={false} persistent />);
    expect(screen.getByRole('alert')).toHaveTextContent(LONG);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('answers its close button with its id, and names it', () => {
    const onClose = vi.fn();
    render(<Toast id="t1" message="Salvo" closeLabel="Fechar aviso" onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(onClose).toHaveBeenCalledWith('t1');
  });

  it('runs its action and stays', () => {
    const onClick = vi.fn();
    render(<Toast message="Item removido" action={{ label: 'Desfazer', onClick }} dataTestId="undo" />);
    fireEvent.click(screen.getByTestId('undo-action'));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('undo')).toBeTruthy();
  });

  it('keeps the action whole and lets a long message wrap beside it', () => {
    render(<Toast message={LONG} action={{ label: 'Tentar novamente', onClick: vi.fn() }} dataTestId="long" />);
    const actions = screen.getByTestId('long-action').parentElement as HTMLElement;
    expect(window.getComputedStyle(actions).flexShrink).toBe('0');
    expect(window.getComputedStyle(actions).maxWidth).toBe('57%');
    expect(window.getComputedStyle(screen.getByTestId('long-message')).flexShrink).toBe('1');
  });

  it('bounds the action label by its button, so a word longer than the room breaks inside it', () => {
    const label = 'Reconfigurar'.repeat(4);
    render(<Toast message="Sem conexão" action={{ label, onClick: vi.fn() }} />);
    const { maxWidth, flexShrink, textAlign } = window.getComputedStyle(screen.getByText(label));
    expect([maxWidth, flexShrink, textAlign]).toEqual(['100%', '1', 'center']);
  });

  it.each([
    ['error', 'assertive'],
    ['default', 'polite'],
    ['success', 'polite'],
    ['warning', 'polite'],
    ['info', 'polite'],
    ['promise', 'polite'],
  ] as const)('is an alert whose live region is right for %s: %s', (variant, live) => {
    render(<Toast message="Aviso" variant={variant} />);
    expect(screen.getByRole('alert')).toHaveAttribute('aria-live', live);
  });

  it('speaks its message on iOS, where there is no live region', () => {
    const announce = vi.fn();
    Object.assign(AccessibilityInfo, { announceForAccessibilityWithOptions: announce });
    const os = vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    render(<Toast message={<Text>Falha em <Text>Mesa 4</Text></Text>} variant="error" />);
    expect(announce).toHaveBeenCalledWith('Falha em Mesa 4', { queue: false });
    os.mockRestore();
  });

  it.each(['light', 'dark'] as const)('draws glass opaque in %s, since nothing blurs behind it', (mode) => {
    render(
      <UiProvider theme={{ mode }}>
        <Toast message="Vidro" glass dataTestId="glass" />
      </UiProvider>,
    );
    const { backgroundColor, borderTopWidth } = window.getComputedStyle(screen.getByTestId('glass'));
    // An opaque colour is written with no alpha, or with an alpha of 1.
    expect(backgroundColor).toMatch(/^rgb\(|, 1(\.0+)?\)$/);
    expect(borderTopWidth).toBe('1px');
  });
});

describe('ToastProvider and ToastContainer (native)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('refuses to work outside its provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<ToastContainer />)).toThrow('ToastContainer must be used within a ToastProvider');
  });

  it('shows two raised at once, oldest first, and takes each away at its own time', () => {
    const { api } = setup();
    act(() => {
      api().addToast({ message: 'Primeiro', duration: 1000 });
      api().addToast({ message: 'Segundo' });
    });
    expect(messages()).toEqual(['Primeiro', 'Segundo']);
    advance(1000);
    expect(messages()).toEqual(['Segundo']);
    advance(3999);
    expect(messages()).toEqual(['Segundo']);
    advance(1);
    expect(messages()).toEqual([]);
  });

  it('takes one away while another comes in, and keeps the newcomer its whole time', () => {
    const { api } = setup();
    const first = raise(api, { message: 'Saindo' });
    advance(4000);
    act(() => {
      api().removeToast(first);
      api().addToast({ message: 'Entrando' });
    });
    expect(messages()).toEqual(['Entrando']);
    advance(4999);
    expect(messages()).toEqual(['Entrando']);
    advance(1);
    expect(messages()).toEqual([]);
  });

  it('shows at most maxToasts, and the next when one leaves', () => {
    const { api } = setup({ maxToasts: 2 });
    const first = raise(api, { message: 'Um', persistent: true });
    raise(api, { message: 'Dois', persistent: true });
    raise(api, { message: 'Três', persistent: true });
    expect(messages()).toEqual(['Um', 'Dois']);
    act(() => api().removeToast(first));
    expect(messages()).toEqual(['Dois', 'Três']);
  });

  it('stacks at the position it is given, with the gap it is given', () => {
    setup({ position: 'bottom-left', gap: 24 });
    const stack = getComputedStyle(screen.getByTestId('toast-container'));
    expect(stack.bottom).toBe('0px');
    expect(stack.gap).toBe('24px');
  });

  it('shows five when no limit is given', () => {
    const { api } = setup();
    ['1', '2', '3', '4', '5', '6'].forEach((message) => raise(api, { message }));
    expect(messages()).toEqual(['1', '2', '3', '4', '5']);
  });

  it.each([
    ['persistent', { persistent: true }],
    ['a duration of 0', { duration: 0 }],
    ['a duration of Infinity', { duration: Infinity }],
  ])('always gives a raised toast with no time limit its close button: %s', (_name, limit) => {
    const { api } = setup({ closeLabel: 'Fechar aviso' });
    raise(api, { message: 'Sem conexão', closable: false, ...limit });
    advance(60_000);
    expect(messages()).toEqual(['Sem conexão']);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(messages()).toEqual([]);
  });

  it('leaves the button out of a timed toast that asks for none', () => {
    const { api } = setup();
    raise(api, { message: 'Salvo', closable: false });
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('closes the toast that was pressed and only it', () => {
    const { api } = setup();
    raise(api, { message: 'Um', dataTestId: 'um' });
    raise(api, { message: 'Dois', dataTestId: 'dois' });
    fireEvent.click(within(screen.getByTestId('um')).getByRole('button'));
    expect(messages()).toEqual(['Dois']);
  });

  it('stops the clock of a toast that was dismissed, and every clock on unmount', () => {
    const { api, unmount } = setup();
    const first = raise(api, { message: 'Um' });
    raise(api, { message: 'Dois' });
    expect(vi.getTimerCount()).toBe(2);
    act(() => api().removeToast(first));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears them all', () => {
    const { api } = setup();
    raise(api, { message: 'Um' });
    raise(api, { message: 'Dois', persistent: true });
    act(() => api().clearAllToasts());
    expect(messages()).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('swaps the loading toast for the outcome, and hands the promise back', async () => {
    const { api } = setup();
    const work = deferred<string>();
    const results: Promise<string>[] = [];
    act(() => {
      results.push(
        api().promise(work.promise, { loading: 'Enviando', success: (name) => `Enviado: ${name}`, error: 'Falhou' }),
      );
    });
    expect(messages()).toEqual(['Enviando']);
    await act(async () => work.resolve('cardápio'));
    expect(messages()).toEqual(['Enviado: cardápio']);
    await expect(Promise.all(results)).resolves.toEqual(['cardápio']);
  });

  it('shows the error, and rejects as the promise did', async () => {
    const { api } = setup();
    const failure = new Error('rede');
    await act(async () => {
      await expect(
        api().promise(Promise.reject(failure), { loading: 'Enviando', success: 'Enviado', error: 'Falhou' }),
      ).rejects.toBe(failure);
    });
    expect(messages()).toEqual(['Falhou']);
    expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'assertive');
  });

  it('leaves Back alone: it asks for no back press while a toast is up', () => {
    const listen = vi.spyOn(BackHandler, 'addEventListener');
    const { api } = setup();
    raise(api, { message: 'Salvo', persistent: true });
    expect(listen).not.toHaveBeenCalled();
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(0);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(messages()).toEqual(['Salvo']);
  });

  it('leaves the screen under it answering presses', () => {
    const onPress = vi.fn();
    const { api } = setup({}, <Pressable role="button" aria-label="Pagar" onPress={onPress} />);
    raise(api, { message: 'Salvo' });
    fireEvent.click(screen.getByRole('button', { name: 'Pagar' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(messages()).toEqual(['Salvo']);
  });
});
