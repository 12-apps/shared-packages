import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { InlineConfirm } from './InlineConfirm.native';
import { Dialog } from '../Dialog/Dialog.native';
import { DialogContent } from '../Dialog/DialogParts.native';
import type { InlineConfirmProps } from './InlineConfirm.types.native';

/**
 * `onLayout` under react-native-web is read from one ResizeObserver and the
 * element's offset box; jsdom lays nothing out, so both are supplied.
 */
const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function layOut(element: HTMLElement, width: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 120 });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

type HostProps = Pick<InlineConfirmProps, 'onConfirm' | 'errorText'> & { onCancel?: () => void; withReturn?: boolean };

/** A row whose trigger hides while the confirmation is open, as a host does. */
function Row({ onConfirm, errorText, onCancel, withReturn = true }: HostProps) {
  const [open, setOpen] = React.useState(true);
  const trigger = React.useRef<HTMLButtonElement | null>(null);
  return (
    <div>
      {open ? null : (
        <button ref={trigger} type="button" data-testid="trigger" onClick={() => setOpen(true)}>
          Remover
        </button>
      )}
      <InlineConfirm
        open={open}
        title="Remover a tela?"
        description="Ela para de mostrar os pedidos."
        irreversibleNote="Não dá para desfazer."
        confirmText="Remover"
        cancelText="Manter"
        errorText={errorText}
        dataTestId="ic"
        onConfirm={onConfirm}
        onCancel={() => {
          onCancel?.();
          setOpen(false);
        }}
        returnFocusTo={withReturn ? () => trigger.current as unknown as NonNullable<ReturnType<NonNullable<InlineConfirmProps['returnFocusTo']>>> : undefined}
      />
    </div>
  );
}

/** The two buttons in the order they are drawn: the action row's flex direction decides it. */
function drawnOrder(): { direction: string; first: string } {
  const row = screen.getByTestId('ic-actions');
  const direction = getComputedStyle(row).flexDirection;
  return { direction, first: direction.endsWith('-reverse') ? 'ic-confirm' : 'ic-cancel' };
}

describe('InlineConfirm (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  it('draws nothing closed', () => {
    render(
      <div data-testid="host">
        <InlineConfirm open={false} title="Remover?" confirmText="Remover" cancelText="Manter" onConfirm={vi.fn()} onCancel={vi.fn()} dataTestId="ic" />
      </div>,
    );
    expect(screen.getByTestId('host')).toBeEmptyDOMElement();
  });

  it('draws the question, the body and the irreversible note apart, named by its question', () => {
    render(<Row onConfirm={vi.fn()} />);
    const root = screen.getByTestId('ic');
    expect(root).toHaveTextContent('Remover a tela?');
    expect(root).toHaveTextContent('Ela para de mostrar os pedidos.');
    expect(screen.getByTestId('ic-irreversible')).toHaveTextContent('Não dá para desfazer.');
    const labelledBy = root.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    expect(document.getElementById(String(labelledBy))).toHaveTextContent('Remover a tela?');
  });

  it('puts focus on the cancel when it opens and runs nothing until the verb', async () => {
    const onConfirm = vi.fn();
    render(<Row onConfirm={onConfirm} />);
    await waitFor(() => expect(screen.getByTestId('ic-cancel')).toHaveFocus());
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('runs the act once while it is pending, the cancel ignored meanwhile', async () => {
    const onConfirm = vi.fn(() => new Promise<void>(() => undefined));
    const onCancel = vi.fn();
    render(<Row onConfirm={onConfirm} onCancel={onCancel} />);
    fireEvent.click(screen.getByTestId('ic-confirm'));
    fireEvent.click(screen.getByTestId('ic-confirm'));
    fireEvent.click(screen.getByTestId('ic-cancel'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByTestId('ic-cancel')).toHaveAttribute('aria-disabled', 'true'));
  });

  it('holds the focus on its own busy row while the write is out', async () => {
    render(<Row onConfirm={() => new Promise<void>(() => undefined)} />);
    fireEvent.click(screen.getByTestId('ic-confirm'));
    const row = screen.getByTestId('ic');
    await waitFor(() => expect(row).toHaveFocus());
    expect(row).toHaveAttribute('aria-busy', 'true');
    expect(row).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('group', { name: 'Remover a tela?' })).toBe(row);
  });

  it('runs the act again once a write has settled', async () => {
    const onConfirm = vi.fn(() => Promise.reject(new Error('Falhou.')));
    render(<Row onConfirm={onConfirm} />);
    fireEvent.click(screen.getByTestId('ic-confirm'));
    await waitFor(() => expect(screen.getByTestId('ic-cancel')).not.toHaveAttribute('aria-disabled', 'true'));
    // react-native-web's press responder takes the live `disabled` in a passive effect, a beat after the DOM shows it.
    await waitFor(() => {
      fireEvent.click(screen.getByTestId('ic-confirm'));
      expect(onConfirm).toHaveBeenCalledTimes(2);
    });
  });

  it('keeps a rejection open with its own sentence, announced, focus on the verb', async () => {
    render(<Row onConfirm={() => Promise.reject(new Error('A tela não respondeu.'))} errorText="Não deu para remover." />);
    fireEvent.click(screen.getByTestId('ic-confirm'));
    await waitFor(() => expect(screen.getByTestId('ic-error')).toHaveTextContent('A tela não respondeu.'));
    expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'assertive');
    expect(screen.getByTestId('ic')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('ic-confirm')).toHaveFocus());
  });

  it('says errorText for a rejection with no message of its own', async () => {
    render(<Row onConfirm={() => Promise.reject(new Error(''))} errorText="Não deu para remover." />);
    fireEvent.click(screen.getByTestId('ic-confirm'));
    await waitFor(() => expect(screen.getByTestId('ic-error')).toHaveTextContent('Não deu para remover.'));
  });

  it('hands focus back to returnFocusTo on cancel, after the host closes it', async () => {
    const onCancel = vi.fn();
    render(<Row onConfirm={vi.fn()} onCancel={onCancel} />);
    expect(screen.getByTestId('ic')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('ic-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('ic')).toBeNull());
    await waitFor(() => expect(screen.getByTestId('trigger')).toHaveFocus());
  });

  it('forgets a failure once closed, so reopening shows none', async () => {
    render(<Row onConfirm={() => Promise.reject(new Error('Falhou.'))} />);
    fireEvent.click(screen.getByTestId('ic-confirm'));
    await waitFor(() => expect(screen.getByTestId('ic-error')).toBeInTheDocument());
    // The error is drawn a render before the buttons are live again. The verb takes the focus in the effects of
    // the render that enables them, after react-native-web's press responder has read it, so the cancel hears the press.
    await waitFor(() => expect(screen.getByTestId('ic-confirm')).toHaveFocus());
    fireEvent.click(screen.getByTestId('ic-cancel'));
    fireEvent.click(screen.getByTestId('trigger'));
    await waitFor(() => expect(screen.getByTestId('ic')).toBeInTheDocument());
    await waitFor(() => expect(screen.queryByTestId('ic-error')).toBeNull());
  });

  it('keeps the buttons in a row, the verb first, when wide; stacks the verb on top below 288', async () => {
    render(<Row onConfirm={vi.fn()} />);
    const root = screen.getByTestId('ic');
    // The cancel is first in the tree either way: first in the focus order.
    const buttons = Array.from(screen.getByTestId('ic-actions').children).map((child) => child.getAttribute('data-testid'));
    expect(buttons).toEqual(['ic-cancel', 'ic-confirm']);
    layOut(root, 390);
    await waitFor(() => expect(drawnOrder()).toEqual({ direction: 'row-reverse', first: 'ic-confirm' }));
    layOut(root, 287);
    await waitFor(() => expect(drawnOrder()).toEqual({ direction: 'column-reverse', first: 'ic-confirm' }));
    layOut(root, 288);
    await waitFor(() => expect(drawnOrder().direction).toBe('row-reverse'));
  });

  it('backs out on Escape where a keyboard exists, handing focus back', async () => {
    const onCancel = vi.fn();
    render(<Row onConfirm={vi.fn()} onCancel={onCancel} />);
    fireEvent.keyUp(screen.getByTestId('ic-cancel'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByTestId('trigger')).toHaveFocus());
  });

  it('backs out of itself on Escape, never out of the dialog around it', async () => {
    // react-native-web's Modal closes on a document `keyup` Escape, so the
    // keyup that follows the confirmation's own keydown must stop there.
    const onCancel = vi.fn();
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} dataTestId="dialog">
        <DialogContent>
          <Row onConfirm={vi.fn()} onCancel={onCancel} />
        </DialogContent>
      </Dialog>,
    );
    const cancel = screen.getByTestId('ic-cancel');
    // The confirmation puts focus on its cancel when it opens.
    await waitFor(() => expect(cancel).toHaveFocus());
    fireEvent.keyDown(cancel, { key: 'Escape', code: 'Escape' });
    // A browser sends the keyup to whatever holds the focus once the keydown is handled.
    fireEvent.keyUp(document.activeElement ?? document.body, { key: 'Escape', code: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps the dialog around it open on Escape while the write is out, and stays itself', async () => {
    // The pressed verb is natively disabled while loading; the row holds the focus, so the keyup starts inside it.
    const onCancel = vi.fn();
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} dataTestId="dialog">
        <DialogContent>
          <Row onConfirm={() => new Promise<void>(() => undefined)} onCancel={onCancel} />
        </DialogContent>
      </Dialog>,
    );
    fireEvent.click(screen.getByTestId('ic-confirm'));
    await waitFor(() => expect(screen.getByTestId('ic')).toHaveFocus());
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape', code: 'Escape' });
    fireEvent.keyUp(document.activeElement ?? document.body, { key: 'Escape', code: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('ic')).toBeInTheDocument();
  });

  it('holds Tab and Shift+Tab on its busy row inside a dialog, so a later Escape closes nothing', async () => {
    const onCancel = vi.fn();
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} dataTestId="dialog">
        <DialogContent>
          <Row onConfirm={() => new Promise<void>(() => undefined)} onCancel={onCancel} />
        </DialogContent>
      </Dialog>,
    );
    fireEvent.click(screen.getByTestId('ic-confirm'));
    const row = screen.getByTestId('ic');
    await waitFor(() => expect(row).toHaveFocus());
    expect(fireEvent.keyDown(row, { key: 'Tab', code: 'Tab' })).toBe(false);
    expect(fireEvent.keyDown(row, { key: 'Tab', code: 'Tab', shiftKey: true })).toBe(false);
    await waitFor(() => expect(row).toHaveFocus());
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape', code: 'Escape' });
    fireEvent.keyUp(document.activeElement ?? document.body, { key: 'Escape', code: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(row).toHaveFocus());
  });
});
