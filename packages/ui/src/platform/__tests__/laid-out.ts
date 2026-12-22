/**
 * LAYOUT FOR A PANEL PLACED BY `use-anchored-panel.native.ts`, WHICH JSDOM DOES
 * NOT DO.
 *
 * jsdom gives every element a size of zero. Here every element has the panel's
 * size, less where its own `maxWidth` is narrower, and the window has its own.
 * The renderer is told of a size when a view mounts (or not even then, `quiet`)
 * and by `settle`: `grow` changes what is drawn and leaves the renderer on the
 * old measure, as a device does for a frame.
 */
/* eslint-disable test-flakiness/no-global-state-mutation --
 * The sizes jsdom lacks ARE global state: `layOut` sets all of it again for each
 * test, and `undo` gives jsdom its own back. */
import { act } from '@testing-library/react';
import { vi } from 'vitest';

export interface Size {
  width: number;
  height: number;
}

export interface LaidOut {
  /** The panel is drawn at this size; the renderer has not been told yet. */
  grow: (size: Size) => void;
  /** The renderer is told of every observed element's size, and has measured it. */
  settle: () => Promise<void>;
  resizeWindow: (size: Size) => void;
  /** Gives jsdom its own sizes back. */
  undo: () => void;
}

const define = (target: object, sizes: Record<string, (this: HTMLElement) => number>): void => {
  for (const [key, get] of Object.entries(sizes)) Object.defineProperty(target, key, { configurable: true, get });
};

// react-native-web keeps the first `ResizeObserver` it makes for the whole file, so what one is told lives out here.
const observed = new Map<Element, () => void>();
let tellsOnMount = true;

class Observer {
  constructor(private readonly tell: ResizeObserverCallback) {}
  observe(target: Element): void {
    const tell = (): void => this.tell([{ target } as ResizeObserverEntry], this as unknown as ResizeObserver);
    observed.set(target, tell);
    if (tellsOnMount) tell();
  }
  unobserve(target: Element): void {
    observed.delete(target);
  }
  disconnect(): void {
    observed.clear();
  }
}

export function layOut(window: Size, panel: Size, { quiet = false } = {}): LaidOut {
  let size = panel;
  tellsOnMount = !quiet;
  const resizeWindow = (next: Size): void => {
    define(document.documentElement, { clientWidth: () => next.width, clientHeight: () => next.height });
    act(() => {
      globalThis.window.dispatchEvent(new Event('resize'));
    });
  };
  vi.stubGlobal('ResizeObserver', Observer);
  define(HTMLElement.prototype, {
    offsetWidth() {
      return Math.min(size.width, Number.parseFloat(getComputedStyle(this).maxWidth) || Infinity);
    },
    offsetHeight: () => size.height,
  });
  resizeWindow(window);
  return {
    grow: (next) => {
      size = next;
    },
    settle: async () => {
      await act(async () => {
        observed.forEach((tell) => tell());
        // eslint-disable-next-line test-flakiness/no-unconditional-wait -- not a guess at a duration: react-native-web reads the size in a zero timer it sets when told, and timers of one delay run in order.
        await new Promise((read) => setTimeout(read, 0));
      });
    },
    resizeWindow,
    undo: () => {
      vi.unstubAllGlobals();
      for (const key of ['offsetWidth', 'offsetHeight']) Reflect.deleteProperty(HTMLElement.prototype, key);
      for (const key of ['clientWidth', 'clientHeight']) Reflect.deleteProperty(document.documentElement, key);
    },
  };
}

/** Where a panel laid out at the window's corner is drawn: its transform applied to the size it has now. */
export function drawnAt(panel: HTMLElement): { left: number; top: number; right: number; bottom: number } {
  const { offsetWidth: width, offsetHeight: height } = panel;
  const moved = { X: 0, Y: 0 };
  for (const [, axis, value, unit] of panel.style.transform.matchAll(/translate([XY])\((-?[\d.]+)(px|%)\)/g)) {
    const along = axis as 'X' | 'Y';
    moved[along] += unit === '%' ? (Number(value) / 100) * (along === 'X' ? width : height) : Number(value);
  }
  return { left: moved.X, top: moved.Y, right: moved.X + width, bottom: moved.Y + height };
}

/** An anchor that answers with this box, wherever jsdom put it. */
export const anchorAt = (x: number, y: number, width = 40, height = 20) => ({
  measureInWindow: vi.fn((done: (x: number, y: number, width: number, height: number) => void) => done(x, y, width, height)),
});
