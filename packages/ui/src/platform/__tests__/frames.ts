import { act } from '@testing-library/react';
import { vi } from 'vitest';

export interface Frames {
  /** The browser draws one frame: what asked for it is called, once. */
  draw: () => void;
  /** How many calls the next frame would make. */
  asked: () => number;
}

/** Frames that come when a test says so, and not with the clock. `vi.unstubAllGlobals` gives jsdom its own back. */
export function holdFrames(): Frames {
  /** Every call ever asked for, at its number less one; one that was made or cancelled leaves its place empty. */
  const calls: (FrameRequestCallback | undefined)[] = [];
  const waiting = (): FrameRequestCallback[] => calls.filter((look) => look !== undefined);
  vi.stubGlobal('requestAnimationFrame', (look: FrameRequestCallback) => calls.push(look));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void calls.fill(undefined, id - 1, id));
  return {
    draw: () => {
      const now = waiting();
      calls.fill(undefined);
      act(() => now.forEach((look) => look(0)));
    },
    asked: () => waiting().length,
  };
}
