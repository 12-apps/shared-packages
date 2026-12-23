import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Platform, Text as RNText, TextInput } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AlertDialog, type AlertDialogProps } from './index.native';
import { pressWithMouse } from '../../../__tests__/press.native';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    Platform: {
      ...actual.Platform,
      get OS() {
        return actual.Platform.OS;
      },
    },
  };
});

/** What the dialog does, through react-native-web; how it looks is in `AlertDialog.look.native.test.tsx`. */
const TITLE = 'Remover a comanda 12?';
const DESCRIPTION = 'Os itens dela saem da mesa.';

type Calls = string[];

/** Every callback writes its name and its arguments, so an order or a stray event object shows. */
const question = (calls: Calls, props: Partial<AlertDialogProps> = {}): React.ReactElement => (
  <AlertDialog
    open
    title={TITLE}
    description={DESCRIPTION}
    onCancel={(...args: unknown[]) => calls.push(['cancel', ...args].join())}
    onClose={(...args: unknown[]) => calls.push(['close', ...args].join())}
    onConfirm={(...args: unknown[]) => calls.push(['confirm', ...args].join())}
    {...props}
  />
);

function ask(props: Partial<AlertDialogProps> = {}): Calls {
  const calls: Calls = [];
  render(question(calls, props));
  return calls;
}

const part = (suffix: string): HTMLElement => screen.getByTestId(`alert-dialog-${suffix}`);
const paper = (): HTMLElement => screen.getByTestId('alert-dialog');
const escape = (): boolean => fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });

afterEach(() => {
  vi.restoreAllMocks();
});

/** Through the prototype, as in the tests of Tabs: the flakiness lint reads `.focus()` as a race. */
async function focusOn(element: HTMLElement): Promise<void> {
  await act(async () => {
    HTMLElement.prototype.focus.call(element);
  });
}

describe('AlertDialog (native) answers', () => {
  it('renders nothing while closed, opens, closes and opens again', async () => {
    const calls: Calls = [];
    const { rerender } = render(question(calls, { open: false }));
    expect(screen.queryAllByTestId('alert-dialog')).toHaveLength(0);
    for (const _time of [1, 2]) {
      rerender(question(calls));
      expect(within(paper()).getByText(TITLE)).toBeInTheDocument();
      expect(within(paper()).getByText(DESCRIPTION)).toBeInTheDocument();
      rerender(question(calls, { open: false }));
      await waitFor(() => expect(screen.queryAllByTestId('alert-dialog')).toHaveLength(0));
    }
    expect(calls).toEqual([]);
  });

  it.each([
    ['the X', 'close-button', ['cancel', 'close']],
    ['Cancel', 'cancel-button', ['cancel', 'close']],
    ['Confirm', 'confirm-button', ['confirm']],
    ['the backdrop', 'backdrop', ['close']],
  ])('%s calls exactly its own, in order and with no argument', (_name, suffix, expected) => {
    const calls = ask();
    pressWithMouse(part(suffix));
    expect(calls).toEqual(expected);
  });

  it('Back, which the web renders as Escape, asks only to close', () => {
    const calls = ask();
    escape();
    expect(calls).toEqual(['close']);
  });

  it('does nothing on a press on the words', () => {
    const calls = ask();
    pressWithMouse(screen.getByText(DESCRIPTION));
    expect(calls).toEqual([]);
  });

  it('needs none of the callbacks', () => {
    render(<AlertDialog open title={TITLE} />);
    for (const suffix of ['close-button', 'cancel-button', 'confirm-button', 'backdrop']) pressWithMouse(part(suffix));
    escape();
    expect(paper()).toBeInTheDocument();
  });

  it('confirms nothing twice while it loads, and, as on the web, still lets the reader leave', () => {
    const calls = ask({ loading: true });
    expect(part('confirm-button')).toBeDisabled();
    expect(part('confirm-button')).toHaveAttribute('aria-busy', 'true');
    expect(within(part('confirm-button')).getByTestId('alert-dialog-loading-spinner')).toBeInTheDocument();
    expect(part('cancel-button')).toBeDisabled();
    pressWithMouse(part('confirm-button'));
    pressWithMouse(part('cancel-button'));
    expect(calls).toEqual([]);
    escape();
    pressWithMouse(part('backdrop'));
    pressWithMouse(part('close-button'));
    expect(calls).toEqual(['close', 'close', 'cancel', 'close']);
  });

  it('keeps the label beside the spinner, and draws no spinner when it is not loading', () => {
    ask({ loading: true, confirmText: 'Remover' });
    expect(screen.getByRole('button', { name: 'Remover' })).toBe(part('confirm-button'));
    cleanup();
    ask();
    expect(screen.queryAllByTestId('alert-dialog-loading-spinner')).toHaveLength(0);
    expect(part('confirm-button')).not.toHaveAttribute('aria-busy', 'true');
  });

  it('disables the confirm alone under confirmDisabled', () => {
    const calls = ask({ confirmDisabled: true });
    pressWithMouse(part('confirm-button'));
    expect(part('confirm-button')).toBeDisabled();
    expect(calls).toEqual([]);
    pressWithMouse(part('cancel-button'));
    expect(calls).toEqual(['cancel', 'close']);
  });

  it('draws no Cancel under showCancel={false}', () => {
    ask({ showCancel: false });
    expect(screen.queryAllByTestId('alert-dialog-cancel-button')).toHaveLength(0);
    expect(part('confirm-button')).toBeInTheDocument();
  });

  it('draws no X under showCloseButton={false}, and Back and the backdrop still close', () => {
    const calls = ask({ showCloseButton: false });
    expect(screen.queryAllByTestId('alert-dialog-close-button')).toHaveLength(0);
    escape();
    pressWithMouse(part('backdrop'));
    expect(calls).toEqual(['close', 'close']);
  });
});

describe('AlertDialog (native) words', () => {
  it('names the buttons as the web does, or as the caller says', () => {
    ask();
    for (const name of ['close', 'Cancel', 'Confirm']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
    cleanup();
    ask({ closeLabel: 'Fechar', cancelText: 'Voltar', confirmText: 'Remover' });
    for (const name of ['Fechar', 'Voltar', 'Remover']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
  });

  it('draws the variant glyph, the one the caller gives, or none', () => {
    ask();
    const drawing = (): string | null | undefined => part('icon').querySelector('path')?.getAttribute('d');
    const info = drawing();
    expect(info).toBeTruthy();
    cleanup();
    ask({ variant: 'destructive' });
    expect(drawing()).toBeTruthy();
    expect(drawing()).not.toBe(info);
    cleanup();
    ask({ icon: <RNText>foto</RNText> });
    expect(part('icon')).toHaveTextContent('foto');
    expect(part('icon').querySelectorAll('svg')).toHaveLength(0);
    cleanup();
    ask({ icon: null });
    expect(screen.queryAllByTestId('alert-dialog-icon')).toHaveLength(0);
  });

  it('draws no title row, icon included, with no title', () => {
    ask({ title: undefined });
    expect(screen.queryAllByTestId('alert-dialog-title')).toHaveLength(0);
    expect(screen.queryAllByTestId('alert-dialog-icon')).toHaveLength(0);
    expect(paper()).not.toHaveAttribute('aria-label');
    expect(paper()).not.toHaveAttribute('aria-labelledby');
  });

  it('takes a node as the description, and the children under it in the same scroller', () => {
    ask({ description: <RNText testID="node">Duas comandas</RNText>, children: ['Mesa ', 4] });
    expect(within(part('description')).getByTestId('node')).toBeInTheDocument();
    const content = part('content');
    expect(content).toHaveTextContent('Duas comandasMesa 4');
    expect(part('description')).not.toHaveTextContent('Mesa 4');
  });

  it('draws no empty description', () => {
    ask({ description: undefined });
    expect(screen.queryAllByTestId('alert-dialog-description')).toHaveLength(0);
    expect(paper()).not.toHaveAttribute('aria-describedby');
  });

  it.each(['testID', 'dataTestId', 'data-testid'])('takes its test id as %s, for every part', (spelling) => {
    ask({ [spelling]: 'sair', loading: true, pulse: true });
    const parts = ['', '-backdrop', '-title', '-icon', '-content', '-description', '-actions', '-pulse'];
    const buttons = ['-close-button', '-cancel-button', '-confirm-button', '-loading-spinner'];
    for (const suffix of [...parts, ...buttons]) expect(screen.getByTestId(`sair${suffix}`)).toBeInTheDocument();
  });

  it('drops the MUI props a caller shared with the web still spreads', () => {
    // jsdom's window is 0 wide, which leaves the paper no width of its own to keep.
    const viewport = vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1280);
    act(() => void window.dispatchEvent(new Event('resize')));
    const mui = { sx: { zIndex: 1 }, maxWidth: 'xs', className: 'mui', style: { opacity: 0 }, id: 'x' };
    ask(mui as Partial<AlertDialogProps>);
    expect(paper()).not.toHaveClass('mui');
    expect(paper()).not.toHaveAttribute('id', 'x');
    expect(paper()).toHaveStyle({ maxWidth: '600px' });
    expect(paper()).not.toHaveStyle({ opacity: '0' });
    viewport.mockRestore();
    act(() => void window.dispatchEvent(new Event('resize')));
  });
});

describe('AlertDialog (native) for a screen reader', () => {
  it('is an alertdialog named by its title and described by its words, on the paper and not the Modal', () => {
    ask();
    const dialog = screen.getByRole('alertdialog', { name: TITLE });
    expect(dialog).toBe(paper());
    expect(dialog).toHaveAttribute('aria-label', TITLE);
    expect(dialog).toHaveAttribute('aria-labelledby', part('title').id);
    expect(dialog).toHaveAccessibleDescription(DESCRIPTION);
    expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-label');
    expect(screen.getByRole('heading', { level: 2, name: TITLE })).toBeInTheDocument();
  });

  it('leaves the browser to the role: no live region, nothing spoken', () => {
    ask();
    expect(part('title')).not.toHaveAttribute('aria-live');
    expect(part('description')).not.toHaveAttribute('aria-live');
  });

  describe('on a device', () => {
    const announce = vi.fn();
    const moveReader = vi.fn();
    const native = AccessibilityInfo as unknown as Record<string, unknown>;

    beforeEach(() => {
      // Neither exists in react-native-web.
      native['announceForAccessibilityWithOptions'] = announce;
      native['sendAccessibilityEvent'] = moveReader;
    });
    afterEach(() => {
      delete native['announceForAccessibilityWithOptions'];
      delete native['sendAccessibilityEvent'];
      announce.mockReset();
      moveReader.mockReset();
    });
    const on = (os: 'ios' | 'android'): void => {
      vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
    };
    const lastStop = (): HTMLElement => moveReader.mock.calls.at(-1)?.[0] as HTMLElement;

    it('speaks the question on iOS when it opens, and not while closed', () => {
      on('ios');
      const calls: Calls = [];
      const { rerender } = render(question(calls, { open: false }));
      expect(announce).not.toHaveBeenCalled();
      rerender(question(calls));
      expect(announce.mock.calls).toEqual([[`${TITLE}. ${DESCRIPTION}`, { queue: true }]]);
      expect(part('title')).not.toHaveAttribute('aria-live');
    });

    it('says the description alone with no title, a node by its words', () => {
      on('ios');
      ask({ title: undefined, description: <RNText>Mesa {4}</RNText> });
      expect(announce.mock.calls).toEqual([['Mesa 4', { queue: true }]]);
    });

    it('makes the question a live region on Android', () => {
      on('android');
      ask();
      expect(part('title')).toHaveAttribute('aria-live', 'polite');
      expect(part('description')).toHaveAttribute('aria-live', 'polite');
      expect(announce).not.toHaveBeenCalled();
    });

    it('asks iOS for a spinner of a size it has, and gives the others the size of the web', () => {
      const side = (): string => getComputedStyle(screen.getByTestId('alert-dialog-loading-spinner').firstElementChild as Element).width;
      on('ios');
      ask({ loading: true });
      expect(side()).toBe('20px');
      cleanup();
      on('android');
      ask({ loading: true });
      expect(side()).toBe('16px');
    });

    it('puts the screen reader on the button that opens focused, once, when the window is up', () => {
      on('android');
      ask({ initialFocus: 'cancel' });
      expect(moveReader).toHaveBeenCalledTimes(1);
      expect(moveReader).toHaveBeenLastCalledWith(part('cancel-button'), 'focus');
    });

    it('puts it on the title when that button is off, never on the paper', () => {
      on('android');
      ask({ confirmDisabled: true });
      expect(lastStop()).toBe(screen.getByRole('heading', { name: TITLE }));
    });

    it('puts it on the title when that button is not drawn', () => {
      on('android');
      ask({ initialFocus: 'cancel', showCancel: false });
      expect(moveReader).toHaveBeenCalledTimes(1);
      expect(lastStop()).toBe(screen.getByRole('heading', { name: TITLE }));
    });

    it('puts it on the title again when a field was used the time before', async () => {
      on('android');
      const calls: Calls = [];
      const props = { confirmDisabled: true, children: <TextInput aria-label="Motivo" /> };
      const { rerender } = render(question(calls, props));
      await focusOn(screen.getByLabelText('Motivo'));
      rerender(question(calls, { ...props, open: false }));
      await waitFor(() => expect(screen.queryAllByTestId('alert-dialog')).toHaveLength(0));
      const before = moveReader.mock.calls.length;
      rerender(question(calls, props));
      await waitFor(() => expect(moveReader).toHaveBeenCalledTimes(before + 1));
      expect(lastStop()).toBe(screen.getByRole('heading', { name: TITLE }));
    });
  });
});

describe('AlertDialog (native) focus', () => {
  it.each<[string, Partial<AlertDialogProps>, string]>([
    ['the confirm by default', {}, 'confirm-button'],
    ['the cancel when asked', { initialFocus: 'cancel' }, 'cancel-button'],
    ['the cancel when it is the emphasised one', { emphasis: 'cancel' }, 'cancel-button'],
    ['the confirm when asked over the emphasis', { emphasis: 'cancel', initialFocus: 'confirm' }, 'confirm-button'],
    ['the confirm when the emphasised cancel is not drawn', { emphasis: 'cancel', showCancel: false }, 'confirm-button'],
  ])('opens on %s', async (_name, props, suffix) => {
    ask(props);
    await waitFor(() => expect(part(suffix)).toHaveFocus());
  });

  it('gives the focus back to the button that opened it, every time', async () => {
    const dialog = (open: boolean): React.ReactElement => (
      <>
        <button type="button">Abrir</button>
        {question([], { open })}
      </>
    );
    const { rerender } = render(dialog(false));
    const opener = screen.getByRole('button', { name: 'Abrir' });
    await focusOn(opener);
    for (const _time of [1, 2]) {
      rerender(dialog(true));
      await waitFor(() => expect(part('confirm-button')).toHaveFocus());
      rerender(dialog(false));
      await waitFor(() => expect(opener).toHaveFocus());
    }
  });

  it('opens on the dialog when that button is off', async () => {
    ask({ loading: true });
    await waitFor(() => expect(paper()).toHaveFocus());
  });

  it('opens on the dialog when that button is not drawn', async () => {
    ask({ initialFocus: 'cancel', showCancel: false });
    await waitFor(() => expect(paper()).toHaveFocus());
  });

  it('opens on the dialog each time that button is off', async () => {
    const calls: Calls = [];
    const { rerender } = render(question(calls, { loading: true }));
    rerender(question(calls, { loading: true, open: false }));
    await waitFor(() => expect(screen.queryAllByTestId('alert-dialog')).toHaveLength(0));
    rerender(question(calls, { loading: true }));
    await waitFor(() => expect(paper()).toHaveFocus());
  });

  it('is a stop of the keyboard only while it holds the focus itself', async () => {
    const calls: Calls = [];
    const { rerender } = render(question(calls));
    expect(paper()).not.toHaveAttribute('tabindex');
    rerender(question(calls, { loading: true }));
    expect(paper()).toHaveAttribute('tabindex', '-1');
    await focusOn(part('close-button'));
    expect(paper()).not.toHaveAttribute('tabindex');
    await waitFor(() => expect(part('close-button')).toHaveFocus());
  });

  it('opens on a button that is on again, after a time it was off', async () => {
    const calls: Calls = [];
    const { rerender } = render(question(calls, { loading: true }));
    rerender(question(calls, { open: false }));
    await waitFor(() => expect(screen.queryAllByTestId('alert-dialog')).toHaveLength(0));
    rerender(question(calls));
    await waitFor(() => expect(part('confirm-button')).toHaveFocus());
    expect(paper()).not.toHaveAttribute('tabindex');
  });

  it('opens on the button each time it opens', async () => {
    const calls: Calls = [];
    const { rerender } = render(question(calls));
    rerender(question(calls, { open: false }));
    await waitFor(() => expect(screen.queryAllByTestId('alert-dialog')).toHaveLength(0));
    rerender(question(calls));
    await waitFor(() => expect(part('confirm-button')).toHaveFocus());
  });

  it('takes the focus from a button that turns off while it holds it', async () => {
    const calls: Calls = [];
    const { rerender } = render(question(calls));
    rerender(question(calls, { loading: true }));
    await waitFor(() => expect(paper()).toHaveFocus());
  });

  it('leaves the focus alone when the button that turned off no longer held it', async () => {
    const calls: Calls = [];
    const field = <TextInput aria-label="Motivo" />;
    const { rerender } = render(question(calls, { children: field }));
    await focusOn(screen.getByLabelText('Motivo'));
    rerender(question(calls, { children: field, loading: true }));
    await waitFor(() => expect(screen.getByLabelText('Motivo')).toHaveFocus());
    rerender(question(calls));
    await focusOn(part('confirm-button'));
    await focusOn(part('close-button'));
    rerender(question(calls, { loading: true }));
    await waitFor(() => expect(part('close-button')).toHaveFocus());
  });

  it('leaves a field that focused itself the focus when the button is off', async () => {
    ask({ confirmDisabled: true, children: <TextInput aria-label="PIN" autoFocus /> });
    await waitFor(() => expect(screen.getByLabelText('PIN')).toHaveFocus());
  });

  it('opens on the dialog again when a field was used the time before', async () => {
    const calls: Calls = [];
    const props = { confirmDisabled: true, children: <TextInput aria-label="Motivo" /> };
    const { rerender } = render(question(calls, props));
    await focusOn(screen.getByLabelText('Motivo'));
    rerender(question(calls, { ...props, open: false }));
    await waitFor(() => expect(screen.queryAllByTestId('alert-dialog')).toHaveLength(0));
    rerender(question(calls, props));
    await waitFor(() => expect(paper()).toHaveFocus());
  });

  it('keeps the focus where the reader is while the dialog renders again', async () => {
    const calls: Calls = [];
    const { rerender } = render(question(calls));
    await focusOn(part('cancel-button'));
    rerender(question(calls, { description: 'Outra' }));
    await waitFor(() => expect(part('cancel-button')).toHaveFocus());
  });
});
