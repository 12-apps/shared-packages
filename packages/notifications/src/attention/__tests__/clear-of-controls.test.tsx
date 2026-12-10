// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AttentionDock } from '../react';

/**
 * An opened dock covers no control of the page (ADR 0121, U5): on opening, and again when the page changes under
 * it, it moves along its edge to the height where no part is over a control's box. jsdom lays nothing out, so the
 * boxes are stubbed: an element's `data-rect="left,top,right,bottom"` is its box, and the dock's box sits at 300.
 */
const DOCK_TOP = 300;
const innerHeight = 800;

type Rect = readonly [number, number, number, number];

/** The dock's own box unless a test places it elsewhere. */
const DOCK_BOX: Rect = [900, DOCK_TOP, 1000, DOCK_TOP + 100];

function rectOf(el: HTMLElement, dockBox: Rect): DOMRect | null {
  if (el.dataset.testid === 'attention-dock') return box(...dockBox);
  const raw = el.dataset.rect;
  if (!raw) return null;
  const [l = 0, t = 0, r = 0, b = 0] = raw.split(',').map(Number);
  return box(l, t, r, b);
}

function box(l: number, t: number, r: number, b: number): DOMRect {
  return { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t, x: l, y: t, toJSON: () => ({}) } as DOMRect;
}

/** Lays every element out at its stubbed box, the dock at `dockBox`. */
function layOut(dockBox: Rect = DOCK_BOX): void {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return rectOf(this as HTMLElement, dockBox) ?? box(0, 0, 0, 0);
  });
}

/**
 * The page under the dock: this test's own container, rendered before each test through testing-library so
 * `cleanup` removes it with everything a test put in it.
 */
function page(): HTMLElement {
  const container = document.querySelector<HTMLElement>('[data-test-page]');
  if (!container) throw new Error('the page renders before each test');
  return container;
}

function control(rect: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.dataset.rect = rect;
  page().appendChild(button);
  return button;
}

/** A node the page adds, as a streamed row or a loading image is. */
function add<T extends HTMLElement>(node: T, at: 'start' | 'end' = 'end'): T {
  if (at === 'start') page().prepend(node);
  else page().append(node);
  return node;
}

/**
 * Adds a row every 100 ms, each step letting the observer hear the last row before the next, until `done` or `limit`
 * ms; resolves to the time it took.
 */
async function streamRows(done: () => boolean, limit: number, elapsed = 0): Promise<number> {
  if (elapsed >= limit || done()) return elapsed;
  await act(async () => {
    add(document.createElement('span'));
    await vi.advanceTimersByTimeAsync(100);
  });
  return streamRows(done, limit, elapsed + 100);
}

beforeEach(() => {
  render(<div data-test-page="" />);
  layOut();
  Object.defineProperty(window, 'innerHeight', { value: innerHeight, configurable: true });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function dock(onClear?: (p: { side: string; y: number }) => void, parts = ['900,300,964,364']) {
  return render(
    <AttentionDock position={{ side: 'right', y: 0.5 }} onMove={() => undefined} onClear={onClear}>
      {parts.map((rect) => (
        <button key={rect} type="button" data-rect={rect}>
          x
        </button>
      ))}
    </AttentionDock>,
  );
}

/** The top the reported spot puts the dock's box at, undoing `y = (top - 8) / (innerHeight - 80)`. */
function topOf(spot: { y: number }): number {
  return spot.y * (innerHeight - 80) + 8;
}

describe('the opened dock keeps off the page controls', () => {
  it('stays where it is when nothing under it is a control', () => {
    const onClear = vi.fn();
    dock(onClear);
    expect(onClear).not.toHaveBeenCalled();
  });

  it('moves along its edge to a height where no part is over a control', () => {
    control('880,280,980,380');
    const onClear = vi.fn();
    dock(onClear);
    const spot = onClear.mock.calls[0]?.[0] as { side: string; y: number };
    expect(spot.side).toBe('right');
    // The part is 64px tall and starts at the dock's top: it clears the 280..380 band above or below.
    const top = topOf(spot);
    expect(top + 64 <= 280 || top >= 380).toBe(true);
  });

  it('finds a gap that is exactly as tall as the dock, which a coarse step would miss', () => {
    // Controls end at 231 and resume at 345: a 114px gap. The 64px part has 50px to spare, but the dock's three
    // parts (a ball, the disc, the "−") span 110px: 100 to 210 relative to the dock's top.
    control('880,191,1000,231');
    control('880,345,1000,385');
    const onClear = vi.fn();
    dock(onClear, ['900,288,940,328', '952,300,1016,364', '964,358,1004,398']);
    const spot = onClear.mock.calls[0]?.[0] as { y: number };
    const shift = topOf(spot) - DOCK_TOP;
    const parts = [
      [288, 328],
      [300, 364],
      [358, 398],
    ];
    for (const [t, b] of parts) {
      expect(t! + shift).toBeGreaterThanOrEqual(231);
      expect(b! + shift).toBeLessThanOrEqual(345);
    }
  });

  it('keeps every control centre free when no height is clear, and says so by moving only to a better spot', () => {
    // A column of 40px controls on a 53px pitch under the dock's x: no gap fits a 64px part.
    for (let i = 0; i < 14; i += 1) control(`910,${60 + i * 53},950,${100 + i * 53}`);
    const onClear = vi.fn();
    dock(onClear);
    const spot = onClear.mock.calls[0]?.[0] as { y: number } | undefined;
    const top = spot ? topOf(spot) : DOCK_TOP;
    for (let i = 0; i < 14; i += 1) {
      const centre = 80 + i * 53;
      expect(centre >= top && centre <= top + 64).toBe(false);
    }
  });

  it('treats the empty note as the box it is, not a disc at its middle', () => {
    // A 110x40 note; a control under its far end, 50px from its centre, is covered by a rect and missed by a disc.
    control('955,300,975,340');
    const onClear = vi.fn();
    dock(onClear, ['860,300,970,340']);
    expect(onClear).toHaveBeenCalled();
  });

  it('counts a control the page holds inert while it loads, which a tap reaches a moment later', () => {
    // Produtos at 390 holds its row switches at `pointer-events: none` while it loads: no tap point finds them, so
    // the dock stayed over one and a tap meant for it folded the dock (FUT-6400).
    const loading = control('880,280,980,380');
    loading.style.pointerEvents = 'none';
    const point = vi.fn(() => [document.body]);
    Object.defineProperty(document, 'elementsFromPoint', { value: point, configurable: true });
    try {
      const onClear = vi.fn();
      dock(onClear);
      const spot = onClear.mock.calls[0]?.[0] as { side: string; y: number } | undefined;
      expect(spot).toBeDefined();
      const top = topOf(spot ?? { y: 0 });
      expect(top + 64 <= 280 || top >= 380).toBe(true);
    } finally {
      Reflect.deleteProperty(document, 'elementsFromPoint');
    }
  });

  it('counts the "−" on the side it takes once the dock crosses the middle', () => {
    // The host hangs the "−" over the button in the bottom half and under it in the top half. Moved up from 500
    // past the middle, a dock placed with the "−" still over the button would land it under the button, on a
    // control (Produtos at 390: the dock moved from 410 to 138 and its "−" covered "Exibir", FUT-6400).
    layOut([952, 500, 1016, 564]);
    // Narrow controls down the button's right edge, clear of the "−": no height fits the button below 192.
    for (const y of [240, 300, 360, 420, 500, 580, 640]) control(`1008,${y},1016,${y + 40}`);
    control('964,250,1004,290');
    const onClear = vi.fn();
    render(
      <AttentionDock position={{ side: 'right', y: 0.68 }} onMove={() => undefined} onClear={onClear}>
        <div data-rect="952,500,1016,564">
          <button type="button" data-rect="952,500,1016,564">
            button
          </button>
          <div data-testid="attention-collapse-spot" data-place="above">
            <button type="button" data-rect="964,454,1004,494">
              −
            </button>
          </div>
        </div>
      </AttentionDock>,
    );
    const spot = onClear.mock.calls[0]?.[0] as { y: number };
    const top = topOf(spot);
    expect(top).toBeLessThan(368);
    // In the top half the "−" hangs 6px under the 64px button: 70..110 below the dock's top. Its control's centre is 270.
    expect(270 >= top + 70 - 4 && 270 <= top + 110 + 4).toBe(false);
  });

  it('places it again when rows arrive after it opened', () => {
    vi.useFakeTimers();
    const onClear = vi.fn();
    dock(onClear);
    expect(onClear).not.toHaveBeenCalled();
    act(() => {
      control('880,280,980,380');
      vi.advanceTimersByTime(400);
    });
    expect(onClear).toHaveBeenCalled();
  });

  it('places it as soon as rows arrive, not once the page has gone quiet', async () => {
    // Pedidos at 1920 with its rows still loading: the dock stayed over a row's "Ações" for 0.4 s after they came,
    // long enough for a tap meant for one to land on the dock (FUT-6400).
    vi.useFakeTimers();
    const onClear = vi.fn();
    dock(onClear);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(onClear).not.toHaveBeenCalled();
    await act(async () => {
      control('880,280,980,380');
      await Promise.resolve();
    });
    expect(onClear).toHaveBeenCalled();
  });

  it('places it again when a control is shown after it opened, with no node added', async () => {
    // A row's control that fades or turns visible changes a style, not the tree: the dock must still clear it.
    vi.useFakeTimers();
    const late = control('880,280,980,380');
    late.style.visibility = 'hidden';
    const onClear = vi.fn();
    dock(onClear);
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(onClear).not.toHaveBeenCalled();
    await act(async () => {
      late.style.visibility = 'visible';
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(onClear).toHaveBeenCalled();
  });

  it('places it again when the layout moves a control with no change to the page, as an image loading does', () => {
    vi.useFakeTimers();
    const moving = control('880,500,980,560');
    const onClear = vi.fn();
    dock(onClear);
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(onClear).not.toHaveBeenCalled();
    act(() => {
      // An image above it loads and pushes it up under the dock; only the image's `load` says so.
      moving.dataset.rect = '880,280,980,380';
      const image = add(document.createElement('img'), 'start');
      vi.advanceTimersByTime(400);
      onClear.mockClear();
      moving.dataset.rect = '880,290,980,390';
      image.dispatchEvent(new Event('load'));
      vi.advanceTimersByTime(400);
    });
    expect(onClear).toHaveBeenCalled();
  });

  it('places it while the page keeps changing, never waiting for a quiet that does not come', async () => {
    // Rows streaming in every 100ms: a pure debounce would leave the dock over the control until they stop.
    vi.useFakeTimers();
    const onClear = vi.fn();
    dock(onClear);
    control('880,280,980,380');
    const elapsed = await streamRows(() => onClear.mock.calls.length > 0, 1000);
    expect(onClear).toHaveBeenCalled();
    expect(elapsed).toBeLessThanOrEqual(600);
  });

  it('places it again when the window is resized', () => {
    vi.useFakeTimers();
    const onClear = vi.fn();
    dock(onClear);
    control('880,280,980,380');
    act(() => {
      window.dispatchEvent(new Event('resize'));
      vi.advanceTimersByTime(400);
    });
    expect(onClear).toHaveBeenCalled();
  });

  it('never moves it once the reader has taken hold of it', () => {
    vi.useFakeTimers();
    const onClear = vi.fn();
    const view = dock(onClear);
    act(() => {
      view.getByTestId('attention-dock').dispatchEvent(new Event('pointerdown', { bubbles: true }));
      control('880,280,980,380');
      vi.advanceTimersByTime(400);
    });
    expect(onClear).not.toHaveBeenCalled();
  });

  it('does nothing without a handler, so a dock a host places itself stays put', () => {
    control('880,280,980,380');
    expect(() => dock()).not.toThrow();
  });
});
