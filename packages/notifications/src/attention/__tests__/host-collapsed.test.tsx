// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AttentionItem } from '../core';
import { AttentionHost, AttentionTab, createAttentionPreferences, type AttentionCollapsedMessages } from '../react';
import { EMPTY_NOTE_MS } from '../react/attention-collapsible';

import { MESSAGES, NOW, bell, registry, sample, views } from './attention-fixture';

/**
 * The folded mode: a host that gives the words gets a half disc on the right
 * edge instead of a button resting over its pages.
 */
const FOLDED: AttentionCollapsedMessages = {
  tab: (count, worst) => (count === 0 ? 'Nothing waiting — open' : `${count} waiting, the worst ${worst} — open`),
  collapse: 'Fold the button',
  empty: 'Nothing to see',
};

function host(items: readonly AttentionItem[], { folds = true }: { readonly folds?: boolean } = {}) {
  const collapsed = folds ? FOLDED : undefined;
  const preferences = createAttentionPreferences({
    storageKey: `attention-folded:${expect.getState().currentTestName ?? ''}`,
  });
  const element = (next: readonly AttentionItem[]) => (
    <AttentionHost
      registry={registry}
      views={views}
      items={next}
      now={NOW}
      messages={MESSAGES}
      preferences={preferences}
      collapsed={collapsed}
    />
  );
  const view = render(element(items));
  return { ...view, preferences, update: (next: readonly AttentionItem[]) => view.rerender(element(next)) };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('the folded button', () => {
  it('rests as a tab with nothing waiting, where an unfolded host draws nothing', () => {
    host([]);
    const tab = screen.getByTestId('attention-tab');
    expect(tab.getAttribute('aria-label')).toBe('Nothing waiting — open');
    expect(tab.getAttribute('data-severity')).toBe('none');
    expect(tab.textContent).toBe('');
    expect(screen.queryAllByTestId('attention-dock')).toHaveLength(0);
  });

  it('carries the count in the colour of the worst, and no button until it is opened', () => {
    host([bell('12', 2), sample('7', 12)]);
    const tab = screen.getByTestId('attention-tab');
    expect(tab.textContent).toBe('2');
    expect(tab.getAttribute('data-severity')).toBe('late');
    expect(tab.getAttribute('aria-label')).toBe('2 waiting, the worst late — open');
    expect(screen.queryAllByTestId('attention-button')).toHaveLength(0);
  });

  it('prints two digits, with the full number in its name', () => {
    host(Array.from({ length: 12 }, (_, i) => bell(`r${i}`, 2)));
    const tab = screen.getByTestId('attention-tab');
    expect(tab.textContent).toBe('12');
    expect(tab.getAttribute('data-count')).toBe('12');
    expect(tab.getAttribute('aria-label')).toBe('12 waiting, the worst calm — open');
  });

  it('prints 99+ past two digits', () => {
    host(Array.from({ length: 120 }, (_, i) => bell(`r${i}`, 2)));
    expect(screen.getByTestId('attention-tab').textContent).toBe('99+');
  });

  it('pulses as the open button does', () => {
    host([sample('7', 12), bell('12', 2)]);
    const tab = screen.getByTestId('attention-tab');
    const pulse = tab.getAttribute('data-pulse');
    expect(pulse).not.toBe('still');
    expect(tab.querySelectorAll('span[aria-hidden]').length).toBeGreaterThan(0);
    fireEvent.click(tab);
    expect(screen.getByTestId('attention-button').getAttribute('data-pulse')).toBe(pulse);
  });

  it('stays still with nothing waiting', () => {
    host([]);
    const tab = screen.getByTestId('attention-tab');
    expect(tab.getAttribute('data-pulse')).toBe('still');
    expect(tab.querySelectorAll('span[aria-hidden]')).toHaveLength(0);
  });

  it('puts the minus under the button at its rest, halfway down', () => {
    host([bell('12', 2)]);
    fireEvent.click(screen.getByTestId('attention-tab'));
    expect(screen.getByTestId('attention-collapse-spot').getAttribute('data-place')).toBe('below');
  });

  it('hides the minus while the list of the others is open', () => {
    host([bell('12', 2), bell('3', 1)]);
    fireEvent.click(screen.getByTestId('attention-tab'));
    fireEvent.click(screen.getByTestId('attention-others'));
    expect(screen.queryAllByTestId('attention-collapse-spot')).toHaveLength(0);
  });

  it('opens into the ordinary button beside a round minus, and folds back on it', () => {
    host([bell('12', 2), sample('7', 12)]);
    fireEvent.click(screen.getByTestId('attention-tab'));
    expect(screen.getByTestId('attention-button').getAttribute('aria-label')).toBe(
      'Next: Room 7, Sample ready, 12 min; 1 more',
    );
    expect(screen.getByTestId('attention-others').textContent).toContain('+1');
    expect(screen.queryAllByTestId('attention-tab')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Fold the button' }));
    expect(screen.getByTestId('attention-tab')).toBeTruthy();
    expect(screen.queryAllByTestId('attention-button')).toHaveLength(0);
  });

  it('says there is nothing to see, and folds itself back a moment later', () => {
    vi.useFakeTimers();
    host([]);
    fireEvent.click(screen.getByTestId('attention-tab'));
    expect(screen.getByRole('status').textContent).toBe('Nothing to see');
    expect(screen.queryAllByTestId('attention-button')).toHaveLength(0);
    act(() => {
      vi.advanceTimersByTime(EMPTY_NOTE_MS);
    });
    expect(screen.getByTestId('attention-tab')).toBeTruthy();
    expect(screen.queryAllByRole('status')).toHaveLength(0);
  });

  it('folds itself back when the last thing waiting leaves', () => {
    const { update } = host([bell('12', 2)]);
    fireEvent.click(screen.getByTestId('attention-tab'));
    expect(screen.getByTestId('attention-button')).toBeTruthy();
    update([]);
    expect(screen.getByTestId('attention-tab')).toBeTruthy();
    expect(screen.queryAllByTestId('attention-dock')).toHaveLength(0);
  });

  it('stays open while something is still waiting', () => {
    const { update } = host([bell('12', 2), bell('3', 1)]);
    fireEvent.click(screen.getByTestId('attention-tab'));
    update([bell('3', 1)]);
    expect(screen.getByTestId('attention-button').getAttribute('aria-label')).toContain('Room 3');
    expect(screen.queryAllByTestId('attention-tab')).toHaveLength(0);
  });

  it('still opens the head item from the open button', () => {
    host([bell('12', 2)]);
    fireEvent.click(screen.getByTestId('attention-tab'));
    fireEvent.click(screen.getByTestId('attention-button'));
    expect(screen.getByRole('dialog', { name: 'Room 12' })).toBeTruthy();
  });

  it('keeps an open sheet mounted when the button folds', () => {
    host([bell('12', 2)]);
    fireEvent.click(screen.getByTestId('attention-tab'));
    fireEvent.click(screen.getByTestId('attention-button'));
    const sheet = screen.getByRole('dialog', { name: 'Room 12' });
    fireEvent.click(screen.getByRole('button', { name: 'Fold the button' }));
    expect(screen.getByTestId('attention-tab')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Room 12' })).toBe(sheet);
  });
});

describe("focus follows the reader's own taps", () => {
  it('lands on the button when the tab opens it, and back on the tab when the minus folds it', async () => {
    host([bell('12', 2)]);
    fireEvent.click(screen.getByTestId('attention-tab'));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('attention-button')));
    fireEvent.click(screen.getByRole('button', { name: 'Fold the button' }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('attention-tab')));
  });

  it('lands on the minus when nothing waits', async () => {
    host([]);
    fireEvent.click(screen.getByTestId('attention-tab'));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('attention-collapse')));
  });

  it('leaves focus alone when it folds by itself', async () => {
    const { update } = host([bell('12', 2)]);
    fireEvent.click(screen.getByTestId('attention-tab'));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('attention-button')));
    // Nobody tapped the minus: the fold is the data's, and focus is not pulled to the tab.
    update([]);
    const tab = await screen.findByTestId('attention-tab');
    await waitFor(() => expect(document.activeElement).not.toBe(tab));
  });
});

/** A 400×800 screen that takes pointer events — jsdom has none of its own. */
function pointerScreen(): void {
  if (typeof window.PointerEvent === 'undefined') {
    class PointerEventStandIn extends MouseEvent {
      readonly pointerId: number;
      constructor(type: string, init: MouseEventInit & { pointerId?: number } = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 1;
      }
    }
    Object.defineProperty(window, 'PointerEvent', { configurable: true, value: PointerEventStandIn });
  }
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 400 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
}

/** Where the tab rests halfway down the right edge of that screen: 40×80, its own size. */
function tabAtRest(tab: HTMLElement): void {
  vi.spyOn(tab, 'getBoundingClientRect').mockReturnValue({
    left: 360,
    top: 360,
    width: 40,
    height: 80,
    right: 400,
    bottom: 440,
    x: 360,
    y: 360,
    toJSON: () => ({}),
  });
}

/** A press on the tab carried to (x, y) and let go there, with the click a mouse drag ends with. */
function dragTab(x: number, y: number): void {
  const tab = screen.getByTestId('attention-tab');
  tabAtRest(tab);
  fireEvent.pointerDown(tab, { clientX: 380, clientY: 400, pointerId: 1 });
  fireEvent.pointerMove(tab, { clientX: x, clientY: y, pointerId: 1 });
  fireEvent.pointerUp(tab, { clientX: x, clientY: y, pointerId: 1 });
  fireEvent.click(tab, { detail: 1 });
}

describe('the drag of the tab itself', () => {
  beforeEach(pointerScreen);

  it('shows a grab hand only where the tab can move', () => {
    host([bell('12', 2)]);
    expect(getComputedStyle(screen.getByTestId('attention-tab')).cursor).toBe('grab');
    cleanup();
    // Mounted alone without onMove it cannot be dragged: a plain button's hand.
    render(<AttentionTab count={0} worst={null} pulse="still" label="Open" zIndex={1} onExpand={() => undefined} />);
    expect(getComputedStyle(screen.getByTestId('attention-tab')).cursor).toBe('pointer');
  });

  it('rests on the right edge until it is dragged', () => {
    host([bell('12', 2)]);
    expect(screen.getByTestId('attention-tab').getAttribute('data-side')).toBe('right');
  });

  it('snaps to the nearer side, opens nothing, and the device remembers the spot', () => {
    const mounted = host([bell('12', 2)]);
    dragTab(40, 100);
    // Dragged, not tapped: still folded.
    expect(screen.queryAllByTestId('attention-dock')).toHaveLength(0);
    expect(screen.getByTestId('attention-tab').getAttribute('data-side')).toBe('left');
    const spot = mounted.preferences.read().tab;
    expect(spot?.side).toBe('left');
    expect(spot?.y).toBeLessThan(0.5);
    expect(spot?.x).toBeUndefined();
    // Its own key: the open button's remembered spot is left alone.
    expect(mounted.preferences.read().dock).toBeNull();
  });

  it('stays where it is let go away from every edge, as a bubble', () => {
    const mounted = host([bell('12', 2)]);
    dragTab(200, 600);
    expect(screen.getByTestId('attention-tab').hasAttribute('data-free')).toBe(true);
    expect(screen.queryAllByTestId('attention-dock')).toHaveLength(0);
    const spot = mounted.preferences.read().tab;
    expect(spot?.x).toBeGreaterThan(0.3);
    expect(spot?.x).toBeLessThan(0.7);
    expect(spot?.y).toBeGreaterThan(0.5);
  });

  it('is drawn mid-drag as a bubble centred where the pointer carried it, on the screen, and free of every edge', () => {
    host([bell('12', 2)]);
    const tab = screen.getByTestId('attention-tab');
    tabAtRest(tab);
    fireEvent.pointerDown(tab, { clientX: 380, clientY: 400, pointerId: 1 });
    fireEvent.pointerMove(tab, { clientX: 200, clientY: 300, pointerId: 1 });
    const moving = screen.getByTestId('attention-tab');
    // Pressed at the half disc's centre (380, 400), carried 180px left and 100px up: the
    // bubble's centre is the half disc's centre moved the same way, (200, 300).
    const style = getComputedStyle(moving);
    expect(Number.parseFloat(style.left) + 22).toBe(200);
    expect(Number.parseFloat(style.top) + 22).toBe(300);
    expect(moving.hasAttribute('data-free')).toBe(true);
    // Carried past the right edge, it stays on the screen.
    fireEvent.pointerMove(tab, { clientX: 520, clientY: 300, pointerId: 1 });
    expect(Number.parseFloat(getComputedStyle(screen.getByTestId('attention-tab')).left)).toBe(400 - 44);
    fireEvent.pointerUp(tab, { clientX: 520, clientY: 300, pointerId: 1 });
  });

  it('goes flush with a side again once dropped near it', () => {
    host([bell('12', 2)]);
    dragTab(200, 600);
    dragTab(390, 300);
    const flush = screen.getByTestId('attention-tab');
    expect(flush.hasAttribute('data-free')).toBe(false);
    expect(flush.getAttribute('data-side')).toBe('right');
  });

  it('folds back to the bubble it was opened from', () => {
    host([bell('12', 2)]);
    dragTab(200, 600);
    fireEvent.click(screen.getByTestId('attention-tab'));
    expect(screen.getByTestId('attention-button')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fold the button' }));
    expect(screen.getByTestId('attention-tab').hasAttribute('data-free')).toBe(true);
  });

  it('never reads a spot the open button was dragged to before the tab could move', () => {
    window.localStorage.setItem(
      `attention-folded:${expect.getState().currentTestName ?? ''}`,
      JSON.stringify({ dock: { side: 'left', y: 1 } }),
    );
    host([bell('12', 2)]);
    expect(screen.getByTestId('attention-tab').getAttribute('data-side')).toBe('right');
  });

  it('drags while nothing waits too', () => {
    host([]);
    dragTab(40, 100);
    expect(screen.getByTestId('attention-tab').getAttribute('data-side')).toBe('left');
  });

  it('opens where the tab is, and the minus folds it back to that same spot', () => {
    host([bell('12', 2)]);
    dragTab(40, 100);
    fireEvent.click(screen.getByTestId('attention-tab'));
    expect(screen.getByTestId('attention-dock').getAttribute('data-side')).toBe('left');
    // Up in the top half: the minus goes under the button, never off the top.
    expect(screen.getByTestId('attention-collapse-spot').getAttribute('data-place')).toBe('below');
    fireEvent.click(screen.getByRole('button', { name: 'Fold the button' }));
    expect(screen.getByTestId('attention-tab').getAttribute('data-side')).toBe('left');
  });

  it('is still a tap under the drag slop', () => {
    host([bell('12', 2)]);
    const tab = screen.getByTestId('attention-tab');
    tabAtRest(tab);
    fireEvent.pointerDown(tab, { clientX: 380, clientY: 400, pointerId: 1 });
    fireEvent.pointerMove(tab, { clientX: 382, clientY: 402, pointerId: 1 });
    fireEvent.pointerUp(tab, { clientX: 382, clientY: 402, pointerId: 1 });
    fireEvent.click(tab);
    expect(screen.getByTestId('attention-button')).toBeTruthy();
  });
});

describe('the drag, while it is open', () => {
  beforeEach(pointerScreen);

  it("moves it while open, never into the device, and folding back returns it to the tab's spot", () => {
    const mounted = host([bell('12', 2)]);
    fireEvent.click(screen.getByTestId('attention-tab'));
    const dock = screen.getByTestId('attention-dock');
    vi.spyOn(dock, 'getBoundingClientRect').mockReturnValue({
      left: 320,
      top: 368,
      width: 64,
      height: 64,
      right: 384,
      bottom: 432,
      x: 320,
      y: 368,
      toJSON: () => ({}),
    });
    fireEvent.pointerDown(dock, { clientX: 350, clientY: 400, pointerId: 1 });
    fireEvent.pointerMove(dock, { clientX: 60, clientY: 300, pointerId: 1 });
    fireEvent.pointerUp(dock, { clientX: 60, clientY: 300, pointerId: 1 });
    // The click a browser fires at the end of the drag, which the dock swallows.
    fireEvent.click(dock);
    expect(screen.getByTestId('attention-dock').getAttribute('data-side')).toBe('left');
    expect(mounted.preferences.read().dock).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Fold the button' }));
    expect(screen.getByTestId('attention-tab').getAttribute('data-side')).toBe('right');
    fireEvent.click(screen.getByTestId('attention-tab'));
    expect(screen.getByTestId('attention-dock').getAttribute('data-side')).toBe('right');
  });

  it('puts the minus over the button once it is dragged into the bottom half', () => {
    host([bell('12', 2)]);
    fireEvent.click(screen.getByTestId('attention-tab'));
    const dock = screen.getByTestId('attention-dock');
    vi.spyOn(dock, 'getBoundingClientRect').mockReturnValue({
      left: 320,
      top: 368,
      width: 64,
      height: 64,
      right: 384,
      bottom: 432,
      x: 320,
      y: 368,
      toJSON: () => ({}),
    });
    fireEvent.pointerDown(dock, { clientX: 350, clientY: 400, pointerId: 1 });
    fireEvent.pointerMove(dock, { clientX: 350, clientY: 740, pointerId: 1 });
    fireEvent.pointerUp(dock, { clientX: 350, clientY: 740, pointerId: 1 });
    fireEvent.click(dock);
    expect(screen.getByTestId('attention-collapse-spot').getAttribute('data-place')).toBe('above');
  });
});

describe('a host that does not fold', () => {
  it('keeps drawing nothing while nothing waits', () => {
    host([], { folds: false });
    expect(screen.queryAllByTestId('attention-tab')).toHaveLength(0);
    expect(screen.queryAllByTestId('attention-dock')).toHaveLength(0);
  });

  it('shows the button at once, with no minus', () => {
    host([bell('12', 2)], { folds: false });
    expect(screen.getByTestId('attention-button')).toBeTruthy();
    expect(screen.queryAllByTestId('attention-collapse')).toHaveLength(0);
  });
});
