import { act, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Button } from '@12-apps/ui/form/Button';
import { UiProvider } from '@12-apps/ui/provider';
import { PortalHost } from '@12-apps/ui/utility/Portal';

import { TOAST_DURATION_MS, createToastStore, createToaster } from '../core';
import { Toast, ToastHost, ToastPortal, ToastSurface, type ToastHostProps } from '../react/index.native';
import * as entry from '../react/index.native';

/**
 * The same host as `host.test.tsx`, drawn by the native half of `@12-apps/ui`.
 * How a card or a column is drawn, the safe area and what iOS speaks are ui's
 * to test (`ToastLayer.native.test.tsx`); here, which toasts are
 * drawn, where, in what order, and what their buttons and clocks do.
 */
const WORDS = { dismissLabel: 'Close it', moreLabel: (n: number) => `${n} more waiting` };

function mount(props: Partial<ToastHostProps> = {}) {
  const store = createToastStore();
  const view = render(<UiProvider><ToastHost {...WORDS} store={store} {...props} /></UiProvider>);
  return { ...view, toaster: createToaster(store), store };
}

const raise = (work: () => void): void => {
  act(work);
};
const pass = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const column = () => within(screen.getByTestId('toast-viewport'));
const sentences = (id = 'toast-viewport'): (string | null)[] =>
  within(screen.getByTestId(id)).queryAllByTestId(/-message$/).map((node) => node.textContent);
const finger = (target: HTMLElement, down: boolean): void => {
  const touch = { identifier: 1, target, pageX: 5, pageY: 5, force: 1 };
  fireEvent[down ? 'touchStart' : 'touchEnd'](target, { touches: down ? [touch] : [], changedTouches: [touch], targetTouches: down ? [touch] : [] });
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('hands a host no style to spread', () => {
  ['TOAST_VIEWPORT_SX', 'inverseColors', 'inverseTheme', 'toastSurfaceSx'].forEach((handle) => expect(Object.keys(entry)).not.toContain(handle));
});

describe('ToastHost on a device: the queue', () => {
  it('draws the newest first, at most three, and says how many wait', () => {
    const { toaster } = mount();
    raise(() => ['A', 'B', 'C', 'D', 'E'].forEach((word) => toaster(word)));
    expect(sentences()).toEqual(['E', 'D', 'C']);
    expect(screen.getByTestId('toast-more').textContent).toBe('2 more waiting');
  });

  it('draws as many as it is told, and no line when none waits', () => {
    const { toaster } = mount({ max: 1 });
    raise(() => void toaster('A', { id: 'a' }));
    expect(screen.queryAllByTestId('toast-more')).toHaveLength(0);
    raise(() => void toaster('B', { id: 'b' }));
    expect(sentences()).toEqual(['B']);
    raise(() => toaster.dismiss('b'));
    expect(sentences()).toEqual(['A']);
  });

  it('leaves after its lifetime, not before; a waiting toast has not started its own', () => {
    const { toaster } = mount({ max: 1 });
    const onDismiss = vi.fn();
    raise(() => {
      toaster('First', { duration: 1000 });
      toaster('Last', { onDismiss });
    });
    pass(TOAST_DURATION_MS - 1);
    expect(sentences()).toEqual(['Last']);
    pass(1);
    expect(onDismiss).toHaveBeenCalledWith('timeout');
    expect(sentences()).toEqual(['First']);
    pass(999);
    expect(sentences()).toEqual(['First']);
    pass(1);
    expect(sentences()).toEqual([]);
  });

  it('stops its clock under a finger, and goes on with what was left', () => {
    const { toaster } = mount();
    raise(() => void toaster('Read me'));
    pass(TOAST_DURATION_MS - 100);
    finger(screen.getByTestId('toast-message'), true);
    pass(TOAST_DURATION_MS * 3);
    expect(sentences()).toEqual(['Read me']);
    finger(screen.getByTestId('toast-message'), false);
    pass(99);
    expect(sentences()).toEqual(['Read me']);
    pass(1);
    expect(sentences()).toEqual([]);
  });

  it('replaces by id in place, with a full lifetime again', () => {
    const { toaster } = mount();
    raise(() => void toaster('One', { id: 'move' }));
    pass(TOAST_DURATION_MS - 1);
    raise(() => void toaster('Two', { id: 'move' }));
    pass(TOAST_DURATION_MS - 1);
    expect(sentences()).toEqual(['Two']);
  });

  it('an action answers and takes the toast away, unless it keeps it', () => {
    const { toaster } = mount();
    const undo = vi.fn();
    const more = vi.fn();
    const onDismiss = vi.fn();
    raise(() => void toaster('Moved', {
      onDismiss,
      actions: [{ label: 'More', onClick: more, keepOpen: true }, { label: 'Undo', onClick: undo }],
    }));
    fireEvent.click(column().getByRole('button', { name: 'More' }));
    expect(more).toHaveBeenCalledTimes(1);
    expect(sentences()).toEqual(['Moved']);
    fireEvent.click(column().getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledWith('action');
    expect(sentences()).toEqual([]);
  });

  it('closes by the button the host named; a toast that says so has none', () => {
    const { toaster } = mount();
    const onDismiss = vi.fn();
    raise(() => void toaster('Saved', { onDismiss }));
    fireEvent.click(screen.getByRole('button', { name: 'Close it' }));
    expect(onDismiss).toHaveBeenCalledWith('close');
    raise(() => void toaster.loading('Sending', { dismissible: false }));
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByTestId('toast-spinner')).toBeTruthy();
  });

  it('an error interrupts, and so does a toast that asks; the rest wait their turn', () => {
    const { toaster } = mount();
    raise(() => {
      toaster('Saved');
      toaster('Now', { assertive: true });
      toaster.error('Failed');
    });
    expect(screen.getAllByRole('alert').map((node) => node.textContent)).toEqual(['Failed', 'Now']);
    expect(screen.getByText('Saved').closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
  });
});

describe('ToastHost on a device: where', () => {
  it('docks a bottom toast above the bar, newest nearest to it, and counts that lane alone', () => {
    const { toaster } = mount({ max: 1, bottomOffset: 56 });
    raise(() => {
      toaster('Top');
      toaster('Copied', { placement: 'bottom' });
      toaster('Copied again', { placement: 'bottom' });
    });
    expect(sentences()).toEqual(['Top']);
    expect(sentences('toast-viewport-bottom')).toEqual(['Copied again']);
    const lane = screen.getByTestId('toast-viewport-bottom');
    expect(within(lane).getByTestId('toast-more').textContent).toBe('1 more waiting');
    expect(getComputedStyle(lane.parentElement as HTMLElement).paddingBottom).toBe('68px');
  });

  it('is drawn over the app by its PortalHost', () => {
    const store = createToastStore();
    render(<UiProvider><PortalHost><ToastHost {...WORDS} store={store} /></PortalHost></UiProvider>);
    raise(() => void createToaster(store)('Saved'));
    expect(within(screen.getByTestId('portal-host-layer')).getByTestId('toast-message').textContent).toBe('Saved');
  });
});

describe('Toast and ToastPortal on a device', () => {
  const slot = () => within(screen.getByTestId('toast-slot'));
  const store = createToastStore();
  const Host = (): React.JSX.Element => <ToastHost {...WORDS} store={store} />;
  const noop = (): void => undefined;

  it.each([
    ['before', false],
    ['after', true],
  ])('lands in the slot of a host written %s it, named by that host', (_when, hostFirst) => {
    const notice = <Toast open message="Table called" onClose={noop} />;
    render(<UiProvider>{hostFirst ? <><Host />{notice}</> : <>{notice}<Host /></>}</UiProvider>);
    expect(slot().getByTestId('toast-message').textContent).toBe('Table called');
    expect(slot().getByRole('button', { name: 'Close it' })).toBeTruthy();
  });

  it('moves to the host that mounts later, and back to its own column when it goes', () => {
    const page = (host: boolean): React.JSX.Element => (
      <UiProvider><Toast open message="Table called" dismissLabel="Close" onClose={noop} />{host && <Host />}</UiProvider>
    );
    const { rerender } = render(page(false));
    expect(sentences('toast-viewport-standalone')).toEqual(['Table called']);
    rerender(page(true));
    expect(screen.queryAllByTestId('toast-viewport-standalone')).toHaveLength(0);
    expect(slot().getByTestId('toast-message')).toBeTruthy();
    rerender(page(false));
    expect(sentences('toast-viewport-standalone')).toEqual(['Table called']);
  });

  it('with two hosts, the one that wraps it wins, else the last mounted', () => {
    const other = createToastStore();
    render(
      <UiProvider>
        <ToastHost dismissLabel="Inner" moreLabel={WORDS.moreLabel} store={other}>
          <Toast open message="Inside" testId="inside" onClose={noop} />
        </ToastHost>
        <ToastHost dismissLabel="Last" moreLabel={WORDS.moreLabel} store={store} />
        <Toast open message="Outside" testId="outside" onClose={noop} />
      </UiProvider>,
    );
    expect(within(screen.getByTestId('inside')).getByRole('button', { name: 'Inner' })).toBeTruthy();
    expect(within(screen.getByTestId('outside')).getByRole('button', { name: 'Last' })).toBeTruthy();
  });

  it('stays with the newer host when the older one goes', () => {
    const older = createToastStore();
    const page = (both: boolean): React.JSX.Element => (
      <UiProvider>
        <Toast open message="Table called" onClose={noop} />
        {both && <ToastHost dismissLabel="Older" moreLabel={WORDS.moreLabel} store={older} />}
        <Host key="newer" />
      </UiProvider>
    );
    const { rerender } = render(page(true));
    rerender(page(false));
    expect(slot().getByRole('button', { name: 'Close it' })).toBeTruthy();
    expect(screen.queryAllByTestId('toast-viewport-standalone')).toHaveLength(0);
  });

  it('is live, asks to leave, and is drawn only while open', () => {
    const onClose = vi.fn();
    const page = (open: boolean, disabled: boolean): React.JSX.Element => (
      <UiProvider><Host /><Toast open={open} message="Moved" duration={300} actions={[{ label: 'Undo', onClick: noop, disabled }]} onClose={onClose} /></UiProvider>
    );
    const { rerender } = render(page(true, true));
    fireEvent.click(slot().getByRole('button', { name: 'Undo' }));
    expect(onClose).not.toHaveBeenCalled();
    rerender(page(true, false));
    fireEvent.click(slot().getByRole('button', { name: 'Undo' }));
    expect(onClose).toHaveBeenLastCalledWith('action');
    pass(300);
    expect(onClose).toHaveBeenLastCalledWith('timeout');
    rerender(page(false, false));
    expect(screen.queryAllByTestId('toast')).toHaveLength(0);
  });

  it('stops its clock under a finger, and starts it again when the host says it changed', () => {
    const onClose = vi.fn();
    const page = (restartKey: number): React.JSX.Element => (
      <UiProvider><Host /><Toast open message="Moved" duration={300} restartKey={restartKey} onClose={onClose} /></UiProvider>
    );
    const { rerender } = render(page(1));
    pass(200);
    finger(slot().getByTestId('toast-message'), true);
    pass(900);
    finger(slot().getByTestId('toast-message'), false);
    pass(99);
    rerender(page(2));
    pass(299);
    expect(onClose).not.toHaveBeenCalled();
    pass(1);
    expect(onClose).toHaveBeenCalledWith('timeout');
  });

  it('stays when an action keeps it, and interrupts only for an error or when asked', () => {
    const onClose = vi.fn();
    const more = vi.fn();
    render(
      <UiProvider>
        <Host />
        <Toast open message="Moved" actions={[{ label: 'More', onClick: more, keepOpen: true }]} onClose={onClose} />
        <Toast open message="Failed" severity="error" onClose={noop} />
        <Toast open message="Now" assertive onClose={noop} />
      </UiProvider>,
    );
    fireEvent.click(slot().getByRole('button', { name: 'More' }));
    expect(more).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    const announced = (role: 'status' | 'alert'): (string | null)[][] =>
      slot().getAllByRole(role).map((node) => [node.getAttribute('aria-live'), within(node).getByTestId('toast-message').textContent]);
    expect(announced('status')).toEqual([['polite', 'Moved']]);
    expect(announced('alert')).toEqual([['assertive', 'Failed'], ['assertive', 'Now']]);
  });

  it('draws a body of the host own, whose buttons answer', () => {
    const onPress = vi.fn();
    render(<UiProvider><Host /><ToastPortal><ToastSurface testId="receipt"><Button onClick={onPress}>Print</Button></ToastSurface></ToastPortal></UiProvider>);
    fireEvent.click(within(slot().getByTestId('receipt')).getByRole('button', { name: 'Print' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
