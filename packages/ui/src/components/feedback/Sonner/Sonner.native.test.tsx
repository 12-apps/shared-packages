import { act, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, BackHandler, Platform, Pressable, Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SonnerProvider, toast, Toaster, useSonner } from './index.native';
import type { SonnerContextType, SonnerProps } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Button } from '../../form/Button/Button.native';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    Platform: { ...actual.Platform, get OS() { return actual.Platform.OS; } },
  };
});

const LONG = 'Não foi possível salvar as alterações do cardápio porque a conexão com a internet caiu';

/** The provider around a screen, driven by the imperative api, the way a host raises most toasts. */
function setup(props: Partial<React.ComponentProps<typeof SonnerProvider>> = {}): {
  rerender: (next: Partial<React.ComponentProps<typeof SonnerProvider>>) => void;
  unmount: () => void;
} {
  const tree = (more: typeof props) => <SonnerProvider dismissLabel="Fechar aviso" {...props} {...more} />;
  const { rerender, unmount } = render(tree({}));
  return { rerender: (next) => rerender(tree(next)), unmount };
}

type Kind = 'toast' | 'success' | 'error' | 'warning' | 'info' | 'loading';

const raise = (title: React.ReactNode, options?: Partial<SonnerProps>, kind: Kind = 'toast'): string => {
  const ids: string[] = [];
  act(() => {
    ids.push(toast[kind](title, options));
  });
  return ids.join();
};
const advance = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const shown = (): HTMLElement[] => screen.queryAllByTestId(/^sonner-\d+$/);
const titles = (): string[] => shown().map((item) => item.textContent ?? '');
const styleOf = (testId: string): CSSStyleDeclaration => window.getComputedStyle(screen.getByTestId(testId));

function resizeWindow(width: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

describe('with no provider (native)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('warns and answers no-provider, and rejects a promise', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(toast.success('Salvo')).toBe('no-provider');
    toast.dismiss();
    await expect(
      toast.promise(Promise.resolve(1), { loading: 'Enviando', success: 'Enviado', error: 'Falhou' }),
    ).rejects.toThrow('No SonnerProvider found');
    expect(warn).toHaveBeenCalledTimes(3);
  });

  it('refuses the hook outside its provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    function Reader(): null {
      useSonner();
      return null;
    }
    expect(() => render(<Reader />)).toThrow('useSonner must be used within a SonnerProvider');
  });
});

describe('Sonner (native)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    Reflect.deleteProperty(document.documentElement, 'clientWidth');
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
  });

  it.each([
    ['toast', 'status', 'polite'],
    ['success', 'status', 'polite'],
    ['warning', 'status', 'polite'],
    ['info', 'status', 'polite'],
    ['loading', 'status', 'polite'],
    ['error', 'alert', 'assertive'],
  ] as const)('raises a %s as a %s that is %s', (kind, role, live) => {
    setup();
    raise('Aviso', {}, kind);
    const item = screen.getByRole(role);
    expect(item).toHaveTextContent('Aviso');
    expect(item).toHaveAttribute('aria-live', live);
    expect(item).toHaveAttribute('aria-atomic', 'true');
  });

  it('interrupts for an important toast, and sets its title heavier', () => {
    setup();
    raise('Pagamento recebido', { important: true }, 'success');
    expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'assertive');
    expect(screen.getByText('Pagamento recebido').style.fontWeight).toBe('600');
  });

  it('speaks the title and the description on iOS, where there is no live region', () => {
    const announce = vi.fn();
    Object.assign(AccessibilityInfo, { announceForAccessibilityWithOptions: announce });
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    setup();
    raise(<Text>Falha na Mesa 4</Text>, { description: 'Tente de novo' }, 'error');
    expect(announce).toHaveBeenCalledWith('Falha na Mesa 4 Tente de novo', { queue: false });
  });

  it('shows two raised at once, oldest first, and takes each away at its own time', () => {
    setup();
    act(() => {
      toast.toast('Primeiro', { duration: 1000 });
      toast.toast('Segundo');
    });
    expect(titles()).toEqual(['Primeiro', 'Segundo']);
    advance(1000);
    expect(titles()).toEqual(['Segundo']);
    advance(2999);
    expect(titles()).toEqual(['Segundo']);
    advance(1);
    expect(titles()).toEqual([]);
  });

  it('takes one away while another comes in, and keeps the newcomer its whole time', () => {
    setup();
    const first = raise('Saindo');
    advance(3000);
    act(() => {
      toast.dismiss(first);
      toast.toast('Entrando');
    });
    expect(titles()).toEqual(['Entrando']);
    advance(3999);
    expect(titles()).toEqual(['Entrando']);
    advance(1);
    expect(titles()).toEqual([]);
  });

  it('dismisses them all, and not the one raised right after', () => {
    setup();
    raise('Um', { persistent: true });
    raise('Dois', { persistent: true });
    act(() => {
      toast.dismiss();
      toast.toast('Três');
    });
    expect(titles()).toEqual(['Três']);
    advance(3999);
    expect(titles()).toEqual(['Três']);
  });

  it('shows the five newest and counts the rest above them', () => {
    setup({ hiddenCountLabel: (count) => `Mais ${count}` });
    ['1', '2', '3', '4', '5'].forEach((title) => raise(title, { persistent: true }));
    expect(screen.queryAllByTestId('sonner-more')).toHaveLength(0);
    raise('6', { persistent: true });
    raise('7', { persistent: true });
    expect(titles()).toEqual(['3', '4', '5', '6', '7']);
    expect(screen.getByTestId('sonner-more')).toHaveTextContent('Mais 2');
    expect(screen.getByTestId('sonner-more').nextElementSibling).toHaveTextContent('3');
    fireEvent.click(screen.getByTestId('sonner-7-close'));
    expect(titles()).toEqual(['2', '3', '4', '5', '6']);
    expect(screen.getByTestId('sonner-more')).toHaveTextContent('Mais 1');
  });

  it('counts the rest in the labels pack when the host gives no words', () => {
    setup();
    ['1', '2', '3', '4', '5', '6'].forEach((title) => raise(title));
    expect(screen.getByTestId('sonner-more')).toHaveTextContent('+1 more');
  });

  it.each([
    ['persistent', 'toast', { persistent: true }],
    ['a duration of 0', 'toast', { duration: 0 }],
    ['a duration of Infinity', 'toast', { duration: Infinity }],
    ['loading', 'loading', {}],
  ] as const)('keeps a toast with no time limit, and always gives it its close button: %s', (_name, kind, limit) => {
    setup();
    raise('Sem conexão', { closable: false, ...limit }, kind);
    advance(60_000);
    expect(titles()).toEqual(['Sem conexão']);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(titles()).toEqual([]);
  });

  it('leaves the button out of a timed toast that asks for none', () => {
    setup();
    raise('Salvo', { closable: false });
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('tells onDismiss of the press, and onClose once of the leaving', () => {
    setup();
    const pressed = { onDismiss: vi.fn(), onClose: vi.fn() };
    const timed = { onDismiss: vi.fn(), onClose: vi.fn() };
    const id = raise('Um', pressed);
    const other = raise('Dois', timed);
    fireEvent.click(within(screen.getByTestId(id)).getByRole('button'));
    expect(titles()).toEqual(['Dois']);
    expect(pressed.onDismiss.mock.calls).toEqual([[id]]);
    expect(pressed.onClose.mock.calls).toEqual([[id]]);
    expect(timed.onClose).not.toHaveBeenCalled();
    advance(4000);
    expect(timed.onClose.mock.calls).toEqual([[other]]);
    expect(timed.onDismiss).not.toHaveBeenCalled();
    expect(pressed.onClose).toHaveBeenCalledTimes(1);
  });

  it('runs its action and its cancel, and stays', () => {
    setup();
    const undo = vi.fn();
    const keep = vi.fn();
    const id = raise('Item removido', {
      persistent: true,
      action: { label: 'Desfazer', onClick: undo },
      cancel: { label: 'Manter', onClick: keep },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    fireEvent.click(screen.getByTestId(`${id}-cancel`));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(keep).toHaveBeenCalledTimes(1);
    expect(shown()).toHaveLength(1);
  });

  it("draws the caller's icon instead of the type's", () => {
    setup();
    raise('Pedido pronto', { icon: <Text>caller icon</Text> }, 'loading');
    raise('Mesa 4', { icon: '4' }, 'success');
    expect(screen.getByText('caller icon')).toBeTruthy();
    expect(screen.getByText('4')).toBeTruthy();
    expect(document.querySelectorAll('[role="progressbar"], svg')).toHaveLength(2); // the two close glyphs
  });

  it('draws an empty toast as a shell that can still be sent away', () => {
    setup();
    raise('');
    expect(titles()).toEqual(['']);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(shown()).toHaveLength(0);
  });

  it('spans a phone and is 356 to 400 wide from sm, and lets its words wrap', async () => {
    setup();
    await act(async () => {}); // the host reads the motion setting
    const id = raise(LONG, { persistent: true, action: { label: 'Tentar novamente', onClick: vi.fn() } });
    resizeWindow(320);
    expect([styleOf(id).minWidth, styleOf(id).maxWidth]).toEqual(['0px', '100%']);
    resizeWindow(600);
    expect([styleOf(id).minWidth, styleOf(id).maxWidth]).toEqual(['356px', '400px']);
    const content = window.getComputedStyle(screen.getByTestId(`${id}-action`).parentElement?.parentElement as HTMLElement);
    expect([content.flexShrink, content.minWidth]).toEqual(['1', '0px']);
  });

  it('wraps a long action or cancel label, and sets it as the button sets its own', () => {
    setup();
    const id = raise('Sem conexão', {
      persistent: true,
      action: { label: 'Abrir configurações de rede', onClick: vi.fn() },
      cancel: { label: 'Continuar sem conexão até a rede voltar', onClick: vi.fn() },
    });
    render(<Button size="xs" color="primary">Abrir</Button>);
    render(<Button size="xs" color="primary" variant="outline">Continuar</Button>);
    const styleOfText = (text: string) => window.getComputedStyle(screen.getByText(text));
    expect(styleOfText('Abrir').color).not.toBe(styleOfText('Continuar').color);
    for (const [text, button] of [
      ['Abrir configurações de rede', 'Abrir'],
      ['Continuar sem conexão até a rede voltar', 'Continuar'],
    ] as const) {
      const [label, own] = [styleOfText(text), styleOfText(button)];
      expect([label.textOverflow, label.whiteSpace]).toEqual(['', 'pre-wrap']); // one line is `ellipsis` and `nowrap`
      expect([label.flexShrink, label.minWidth, label.textAlign]).toEqual(['1', '0px', 'center']);
      const face = ({ color, fontFamily, fontSize, fontWeight, lineHeight }: CSSStyleDeclaration) =>
        [color, fontFamily, fontSize, fontWeight, lineHeight];
      expect(face(label)).toEqual(face(own));
    }
    expect(screen.getByTestId(`${id}-action`).textContent).toBe('Abrir configurações de rede');
  });

  it('stands at the top, clear of the insets of a phone on its side', () => {
    render(
      <SafeAreaInsetsContext.Provider value={{ top: 0, right: 47, bottom: 21, left: 47 }}>
        <SonnerProvider dismissLabel="Fechar aviso" />
      </SafeAreaInsetsContext.Provider>,
    );
    raise('Salvo');
    const { top, paddingTop, paddingRight, paddingBottom, paddingLeft } = styleOf('sonner');
    expect([top, paddingTop, paddingRight, paddingBottom, paddingLeft]).toEqual(['0px', '16px', '63px', '37px', '63px']);
  });

  it('stands still from the first frame under reduced motion', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    setup();
    await act(async () => {});
    const id = raise('Salvo');
    expect(styleOf(`${id}-item`).transform).toBe('translateX(0px)');
  });

  it.each(['light', 'dark'] as const)('draws glass opaque in %s, since nothing blurs behind it', (mode) => {
    render(
      <UiProvider theme={{ mode }}>
        <SonnerProvider dismissLabel="Fechar aviso" />
      </UiProvider>,
    );
    const id = raise('Vidro', { variant: 'glass' });
    expect(styleOf(id).backgroundColor).toMatch(/^rgb\(|, 1(\.0+)?\)$/);
  });

  it('draws minimal as a bar at the side, with no border around it', () => {
    setup();
    const { borderLeftWidth, borderTopWidth, boxShadow } = styleOf(raise('Simples', { variant: 'minimal' }));
    expect([borderLeftWidth, borderTopWidth, boxShadow]).toEqual(['4px', '0px', '']);
  });

  it('stops the clock of a toast that was dismissed, and every clock on unmount', () => {
    const { unmount } = setup();
    const first = raise('Um');
    raise('Dois');
    const running = vi.getTimerCount();
    act(() => toast.dismiss(first));
    expect(vi.getTimerCount()).toBe(running - 1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('swaps the loading toast for the outcome, and hands the promise back', async () => {
    setup();
    const held: { resolve?: (value: string) => void } = {};
    const work = new Promise<string>((resolve) => {
      held.resolve = resolve;
    });
    const results: Promise<string>[] = [];
    act(() => {
      results.push(toast.promise(work, { loading: 'Enviando', success: (name) => `Enviado: ${name}`, error: 'Falhou' }));
    });
    expect(titles()).toEqual(['Enviando']);
    await act(async () => held.resolve?.('cardápio'));
    expect(titles()).toEqual(['Enviado: cardápio']);
    await expect(Promise.all(results)).resolves.toEqual(['cardápio']);
  });

  it('shows the error, and rejects as the promise did', async () => {
    setup();
    const failure = new Error('rede');
    await act(async () => {
      await expect(
        toast.promise(Promise.reject(failure), {
          loading: 'Enviando',
          success: 'Enviado',
          error: (error) => `Falhou: ${error.message}`,
        }),
      ).rejects.toBe(failure);
    });
    expect(titles()).toEqual(['Falhou: rede']);
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('names the close button in the words it was last given', () => {
    const { rerender } = setup();
    rerender({ dismissLabel: 'Dispensar' });
    raise('Salvo');
    expect(screen.getByRole('button', { name: 'Dispensar' })).toBeTruthy();
  });

  it('leaves Back alone: it asks for no back press while a toast is up', () => {
    const listen = vi.spyOn(BackHandler, 'addEventListener');
    setup();
    raise('Salvo', { persistent: true });
    expect(listen).not.toHaveBeenCalled();
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(0);
  });

  it('is the same provider as Toaster, whose hook raises over a screen that still answers presses', () => {
    const onPress = vi.fn();
    const held: SonnerContextType[] = [];
    function Page(): React.JSX.Element {
      const api = useSonner();
      React.useEffect(() => {
        held.push(api);
      }, [api]);
      return <Pressable role="button" aria-label="Pagar" onPress={onPress} />;
    }
    render(
      <Toaster dismissLabel="Fechar aviso">
        <Page />
      </Toaster>,
    );
    act(() => {
      held[0]?.info('Salvo');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Pagar' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(titles()).toEqual(['Salvo']);
    expect(held).toHaveLength(1); // raising a toast does not render what reads the hook
  });
});
