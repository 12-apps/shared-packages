// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createTheme, ThemeProvider } from '@12-apps/ui/mui/styles';

import { TOAST_DURATION_MS, createToastStore, createToaster } from '../core';
import { Toast, ToastHost, ToastPortal, ToastSurface } from '../react';
import * as entry from '../react';

/**
 * The column as a host mounts it: one `ToastHost`, toasts raised from outside
 * React, and declarative toasts rendered by the host. The copy is a made-up
 * shop's so nothing leans on an adopter's words.
 */

const WORDS = { dismissLabel: 'Close it', moreLabel: (n: number) => `${n} more waiting` };

function mount(store = createToastStore(), max?: number) {
  const toaster = createToaster(store);
  const view = render(<ToastHost {...WORDS} store={store} max={max} />);
  return { ...view, toaster, store };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('hands a host no style to spread', () => {
  ['TOAST_VIEWPORT_SX', 'inverseColors', 'inverseTheme', 'toastSurfaceSx'].forEach((handle) => expect(Object.keys(entry)).not.toContain(handle));
});

describe('ToastHost', () => {
  it('draws a raised toast in the column at the top of the screen', () => {
    const { toaster } = mount();
    act(() => {
      toaster('Saved', { severity: 'success', testId: 'saved' });
    });

    const viewport = screen.getByTestId('toast-viewport');
    expect(within(viewport).getByTestId('saved-message').textContent).toBe('Saved');
    // Under <body>, not where the host was mounted: a fixed column inside a
    // transformed shell would be positioned against the shell.
    expect(viewport.parentElement).toBe(document.body);
    expect(getComputedStyle(viewport).position).toBe('fixed');
    expect(getComputedStyle(viewport).bottom).not.toBe('');
  });

  const errorOn = (mode: 'light' | 'dark') => {
    const theme = createTheme({ palette: { mode } });
    const store = createToastStore();
    render(
      <ThemeProvider theme={theme}>
        <ToastHost {...WORDS} store={store} />
      </ThemeProvider>,
    );
    act(() => {
      createToaster(store).error('Hello', { testId: 'hello' });
    });
    const card = screen.getByTestId('hello');
    const [glyph] = card.getElementsByTagName('svg');
    return { palette: theme.palette, card: getComputedStyle(card), glyph: getComputedStyle(glyph!) };
  };

  it('paints the inverse surface: near-black on a light theme', () => {
    const { palette, card } = errorOn('light');
    expect(card.backgroundColor).toBe(hexToRgb(palette.grey[900]));
    expect(card.color).toBe('rgb(255, 255, 255)');
  });

  it('turns over on a dark theme: a light card', () => {
    const { palette, card } = errorOn('dark');
    expect(card.backgroundColor).toBe(hexToRgb(palette.grey[100]));
  });

  // The card reads its OWN theme — the inverse of the page's.
  it.each([
    ['light', 'light'],
    ['dark', 'dark'],
  ] as const)('marks an error on a %s page in the %s step, which reads on the card', (mode, step) => {
    const { palette, glyph } = errorOn(mode);
    expect(glyph.color).toBe(hexToRgb(palette.error[step]));
  });

  it('leaves on its own after its lifetime, and not before', () => {
    const { toaster } = mount();
    const onDismiss = vi.fn();
    act(() => {
      toaster('Moved', { testId: 'moved', onDismiss });
    });
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS - 1);
    });
    expect(screen.getByTestId('moved')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryAllByTestId('moved')).toHaveLength(0);
    expect(onDismiss).toHaveBeenCalledWith('timeout');
  });

  it('stops the clock while the pointer is on it', () => {
    const { toaster } = mount();
    act(() => {
      toaster('Read me', { testId: 'read' });
    });
    fireEvent.mouseEnter(screen.getByTestId('read').parentElement as HTMLElement);
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS * 3);
    });
    expect(screen.getByTestId('read')).toBeTruthy();
    fireEvent.mouseLeave(screen.getByTestId('read').parentElement as HTMLElement);
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS);
    });
    expect(screen.queryAllByTestId('read')).toHaveLength(0);
  });

  it('keeps a persistent toast until it is closed, and names the close button', () => {
    const { toaster } = mount();
    const onDismiss = vi.fn();
    act(() => {
      toaster('Not saved', { severity: 'error', testId: 'err', duration: null, onDismiss });
    });
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    const close = screen.getByRole('button', { name: 'Close it' });
    fireEvent.click(close);
    expect(screen.queryAllByTestId('err')).toHaveLength(0);
    expect(onDismiss).toHaveBeenCalledWith('close');
  });

  it('runs an action and leaves, unless the action keeps it open', () => {
    const { toaster } = mount();
    const undo = vi.fn();
    const peek = vi.fn();
    act(() => {
      toaster('Moved', {
        testId: 'moved',
        actions: [
          { label: 'Undo', onClick: undo, testId: 'undo' },
          { label: 'Peek', onClick: peek, keepOpen: true, testId: 'peek' },
        ],
      });
    });
    fireEvent.click(screen.getByTestId('peek'));
    expect(peek).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('moved')).toBeTruthy();
    fireEvent.click(screen.getByTestId('undo'));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryAllByTestId('moved')).toHaveLength(0);
  });

  it('draws a disabled action as disabled', () => {
    const { toaster } = mount();
    act(() => {
      toaster('Moved', { actions: [{ label: 'Undo', onClick: vi.fn(), disabled: true, testId: 'undo' }] });
    });
    expect((screen.getByTestId('undo') as HTMLButtonElement).disabled).toBe(true);
  });

  it('draws the newest toast first and says how many wait beyond the cap', () => {
    const { toaster } = mount(createToastStore(), 2);
    act(() => {
      toaster('one', { testId: 't1' });
      toaster('two', { testId: 't2' });
      toaster('three', { testId: 't3' });
    });
    const viewport = screen.getByTestId('toast-viewport');
    const drawn = within(viewport)
      .getAllByTestId(/^t\d$/)
      .map((node) => node.getAttribute('data-testid'));
    expect(drawn).toEqual(['t3', 't2']);
    expect(screen.getByTestId('toast-more').textContent).toBe('1 more waiting');
  });

  it('announces an error assertively and everything else politely', () => {
    const { toaster } = mount();
    act(() => {
      toaster('Refused', { severity: 'error', testId: 'err' });
      toaster('Fine', { testId: 'ok' });
    });
    expect(screen.getByRole('alert').textContent).toContain('Refused');
    const polite = screen.getByTestId('toast-viewport').querySelector('[aria-live="polite"]');
    expect(polite?.textContent).toContain('Fine');
  });

  it('stays announced when a sheet marks the rest of the page aria-hidden', async () => {
    mount();
    const viewport = screen.getByTestId('toast-viewport');
    // What MUI's modal manager does to every other child of <body>.
    viewport.setAttribute('aria-hidden', 'true');
    await act(async () => {
      await Promise.resolve();
    });
    expect(viewport.hasAttribute('aria-hidden')).toBe(false);
  });

  it('announces a non-error assertively when the caller asks it to', () => {
    const { toaster } = mount();
    act(() => {
      toaster('Mesa 4 chamou', { testId: 'call', assertive: true });
    });
    expect(screen.getByRole('alert').textContent).toContain('Mesa 4 chamou');
  });

  it('marks the column as the toast column for a screen-review probe', () => {
    mount();
    expect(screen.getByTestId('toast-viewport').hasAttribute('data-ui-toast-column')).toBe(true);
  });

  it('shows a spinner for a loading toast and no close button when not dismissible', () => {
    const { toaster } = mount();
    act(() => {
      toaster('Sending', { severity: 'loading', testId: 'load', dismissible: false });
    });
    expect(screen.getByTestId('toast-spinner')).toBeTruthy();
    expect(screen.queryAllByTestId('load-close')).toHaveLength(0);
  });
});

describe('the bottom lane', () => {
  function mountWithBar(bottomOffset?: string) {
    const store = createToastStore();
    render(<ToastHost {...WORDS} store={store} bottomOffset={bottomOffset} />);
    return createToaster(store);
  }

  it('draws a bottom toast above the bar, and every other toast in the top column', () => {
    const toaster = mountWithBar('var(--bar-height, 0px)');
    act(() => {
      toaster('Item added', { testId: 'added' });
      toaster('Code copied', { testId: 'copied', placement: 'bottom' });
    });
    const top = screen.getByTestId('toast-viewport');
    const bottom = screen.getByTestId('toast-viewport-bottom');
    expect(within(top).getByTestId('added')).toBeTruthy();
    expect(within(top).queryAllByTestId('copied')).toHaveLength(0);
    expect(within(bottom).getByTestId('copied')).toBeTruthy();
    expect(within(bottom).queryAllByTestId('added')).toHaveLength(0);
    expect(bottom.parentElement).toBe(document.body);
    expect(getComputedStyle(bottom).position).toBe('fixed');
    expect(bottomRule(bottom)).toContain('+ var(--bar-height, 0px) + 0.75rem');
    // Its own height, so it covers nothing above the toast: no top edge.
    expect(getComputedStyle(bottom).top).toBe('');
    // The marker is inside the lane, on a static box, never on the fixed lane itself.
    expect(bottom.hasAttribute('data-ui-toast-column')).toBe(false);
    expect(within(bottom).getByTestId('copied').closest('[data-ui-toast-column]')?.getAttribute('data-ui-toast-column')).toBe('bottom');
    expect(top.getAttribute('data-ui-toast-column')).toBe('');
  });

  it("stays docked when a host moves the top column with a [data-ui-toast-column] rule", () => {
    // The shapes of two hosts' global column rules: a storefront's notice
    // offset and a register's md+ corner.
    const hostRules = document.createElement('style');
    hostRules.textContent =
      'body [data-ui-toast-column] { top: 80px; }\n' +
      '[data-ui-toast-column] { top: auto !important; margin-left: 0 !important; margin-right: auto !important; }';
    document.head.appendChild(hostRules);
    try {
      const toaster = mountWithBar('var(--bar-height, 0px)');
      act(() => {
        toaster('Code copied', { testId: 'copied', placement: 'bottom' });
      });
      const lane = screen.getByTestId('toast-viewport-bottom');
      const marked = within(lane).getByTestId('copied').closest<HTMLElement>('[data-ui-toast-column]');
      // The rules reach the marker, which draws no box, so neither `top` nor a margin does anything…
      expect(marked).not.toBeNull();
      expect(getComputedStyle(marked as HTMLElement).display).toBe('contents');
      // …and never the fixed lane: no top edge to stretch it, and its bottom rule intact.
      expect(lane.matches('[data-ui-toast-column]')).toBe(false);
      expect(getComputedStyle(lane).position).toBe('fixed');
      expect(getComputedStyle(lane).top).toBe('');
      expect(bottomRule(lane)).toContain('+ var(--bar-height, 0px) + 0.75rem');
      // The top column still takes the host's rule, as on main.
      expect(screen.getByTestId('toast-viewport').matches('body [data-ui-toast-column]')).toBe(true);
    } finally {
      hostRules.remove();
    }
  });

  it('caps each lane at max on its own, each with its own count of the rest', () => {
    const store = createToastStore();
    render(<ToastHost {...WORDS} store={store} max={1} />);
    const toaster = createToaster(store);
    act(() => {
      toaster('top one', { testId: 't1' });
      toaster('bottom one', { testId: 'b1', placement: 'bottom' });
      toaster('top two', { testId: 't2' });
      toaster('bottom two', { testId: 'b2', placement: 'bottom' });
      toaster('bottom three', { testId: 'b3', placement: 'bottom' });
    });
    const top = screen.getByTestId('toast-viewport');
    const bottom = screen.getByTestId('toast-viewport-bottom');
    expect(within(top).getAllByTestId(/^[tb]\d$/).map((n) => n.getAttribute('data-testid'))).toEqual(['t2']);
    expect(within(top).getByTestId('toast-more').textContent).toBe('1 more waiting');
    expect(within(bottom).getAllByTestId(/^[tb]\d$/).map((n) => n.getAttribute('data-testid'))).toEqual(['b3']);
    expect(within(bottom).getByTestId('toast-more').textContent).toBe('2 more waiting');
  });

  it('draws the newest bottom toast last, nearest the bar, and says how many wait', () => {
    const store = createToastStore();
    render(<ToastHost {...WORDS} store={store} max={2} />);
    const toaster = createToaster(store);
    act(() => {
      toaster('one', { testId: 'b1', placement: 'bottom' });
      toaster('two', { testId: 'b2', placement: 'bottom' });
      toaster('three', { testId: 'b3', placement: 'bottom' });
    });
    const bottom = screen.getByTestId('toast-viewport-bottom');
    expect(within(bottom).getAllByTestId(/^b\d$/).map((n) => n.getAttribute('data-testid'))).toEqual(['b2', 'b3']);
    expect(within(bottom).getByTestId('toast-more').textContent).toBe('1 more waiting');
    // Bottom toasts never count into the top column's line.
    expect(within(screen.getByTestId('toast-viewport')).queryAllByTestId('toast-more')).toHaveLength(0);
  });

  it('sits at the bottom edge gap when the host names no bar', () => {
    mountWithBar();
    expect(bottomRule(screen.getByTestId('toast-viewport-bottom'))).toContain('+ 0px + 0.75rem');
  });

  it('keeps the default: with no placement, nothing is drawn in the bottom lane', () => {
    const toaster = mountWithBar('64px');
    act(() => {
      toaster('Saved', { testId: 'saved' });
    });
    expect(within(screen.getByTestId('toast-viewport')).getByTestId('saved')).toBeTruthy();
    expect(screen.getByTestId('toast-viewport-bottom').textContent).toBe('');
  });

  it('announces a bottom toast politely once, from a region mounted before it', () => {
    const toaster = mountWithBar('64px');
    const region = screen.getByTestId('toast-viewport-bottom').querySelector('[aria-live="polite"]');
    expect(region).not.toBeNull();
    act(() => {
      toaster('Code copied', { testId: 'copied', placement: 'bottom' });
    });
    expect(region?.textContent).toContain('Code copied');
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    expect(screen.getByTestId('toast-viewport').textContent).not.toContain('Code copied');
  });

  it('leaves on its own clock, and a re-raise by id replaces it in place and restarts it', () => {
    const toaster = mountWithBar('64px');
    act(() => {
      toaster('Code copied', { id: 'copied', testId: 'copied', placement: 'bottom' });
    });
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS - 1_000);
    });
    act(() => {
      toaster('Code copied again', { id: 'copied', testId: 'copied', placement: 'bottom' });
    });
    expect(screen.getAllByTestId('copied')).toHaveLength(1);
    expect(screen.getByTestId('copied-message').textContent).toBe('Code copied again');
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS - 1_000);
    });
    expect(screen.getAllByTestId('copied')).toHaveLength(1);
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(screen.queryAllByTestId('copied')).toHaveLength(0);
  });

  it('moves a toast between lanes when it is raised again by id with another placement', () => {
    const toaster = mountWithBar('64px');
    act(() => {
      toaster('Code copied', { id: 'copied', testId: 'copied', placement: 'bottom' });
    });
    act(() => {
      toaster('Code copied', { id: 'copied', testId: 'copied' });
    });
    expect(within(screen.getByTestId('toast-viewport')).getAllByTestId('copied')).toHaveLength(1);
    expect(within(screen.getByTestId('toast-viewport-bottom')).queryAllByTestId('copied')).toHaveLength(0);
  });

  it('closes a bottom toast from its own button', () => {
    const toaster = mountWithBar();
    act(() => {
      toaster('Code copied', { testId: 'copied', placement: 'bottom' });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Close it' }));
    expect(screen.queryAllByTestId('copied')).toHaveLength(0);
  });

  it('stays announced when a sheet marks the rest of the page aria-hidden', async () => {
    mountWithBar();
    const lane = screen.getByTestId('toast-viewport-bottom');
    lane.setAttribute('aria-hidden', 'true');
    await act(async () => {
      await Promise.resolve();
    });
    expect(lane.hasAttribute('aria-hidden')).toBe(false);
  });
});

describe('declarative toasts', () => {
  it('portals a host body into the same column, under the queue', () => {
    const store = createToastStore();
    render(
      <ToastHost {...WORDS} store={store}>
        <ToastPortal>
          <ToastSurface testId="receipt">My own body</ToastSurface>
        </ToastPortal>
      </ToastHost>,
    );
    const slot = screen.getByTestId('toast-slot');
    expect(within(slot).getByTestId('receipt').textContent).toBe('My own body');
    expect(screen.getByTestId('receipt').getAttribute('data-ui-overlay')).toBe('');
  });

  it('finds a host mounted beside it rather than around it', () => {
    render(
      <>
        <ToastPortal>
          <span data-testid="beside">x</span>
        </ToastPortal>
        <ToastHost {...WORDS} store={createToastStore()} />
      </>,
    );
    expect(within(screen.getByTestId('toast-slot')).getByTestId('beside').textContent).toBe('x');
    expect(screen.queryAllByTestId('toast-viewport-standalone')).toHaveLength(0);
  });

  it('stands alone in the same place when no host is mounted', () => {
    render(
      <ToastPortal>
        <span data-testid="alone">x</span>
      </ToastPortal>,
    );
    const column = screen.getByTestId('toast-viewport-standalone');
    expect(within(column).getByTestId('alone')).toBeTruthy();
    expect(getComputedStyle(column).position).toBe('fixed');
  });

  it('draws the packaged card while open, asks to leave on time, and takes live props', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <ToastHost {...WORDS} store={createToastStore()}>
        <Toast
          open
          message="Moved"
          onClose={onClose}
          testId="live"
          actions={[{ label: 'Undo', onClick: vi.fn(), disabled: true, testId: 'live-undo' }]}
        />
      </ToastHost>,
    );
    expect((screen.getByTestId('live-undo') as HTMLButtonElement).disabled).toBe(true);
    rerender(
      <ToastHost {...WORDS} store={createToastStore()}>
        <Toast
          open
          message="Moved"
          onClose={onClose}
          testId="live"
          actions={[{ label: 'Undo', onClick: vi.fn(), testId: 'live-undo' }]}
        />
      </ToastHost>,
    );
    expect((screen.getByTestId('live-undo') as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole('button', { name: 'Close it' })).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS);
    });
    expect(onClose).toHaveBeenCalledWith('timeout');
  });

  it('draws nothing while closed', () => {
    render(<Toast open={false} message="x" onClose={vi.fn()} testId="shut" />);
    expect(screen.queryAllByTestId('shut')).toHaveLength(0);
  });
});

/** The lane's `bottom` rule as written, offset included (jsdom does not resolve env() or var()):
 * the emotion class the lane carries. */
function bottomRule(node: HTMLElement): string {
  for (const sheet of Array.from(document.styleSheets)) {
    for (const rule of Array.from(sheet.cssRules)) {
      const ownClass = rule instanceof CSSStyleRule && node.classList.contains(rule.selectorText.replace(/^\./, ''));
      if (ownClass && rule.style.bottom !== '') {
        return rule.style.bottom;
      }
    }
  }
  return getComputedStyle(node).bottom;
}

function hexToRgb(hex: string): string {
  const value = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}
