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
  const waiting = new Map<number, FrameRequestCallback>();
  let id = 0;
  vi.stubGlobal('requestAnimationFrame', (look: FrameRequestCallback) => {
    id += 1;
    waiting.set(id, look);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (asked: number) => void waiting.delete(asked));
  return {
    draw: () => {
      const now = [...waiting.values()];
      waiting.clear();
      act(() => now.forEach((look) => look(0)));
    },
    asked: () => waiting.size,
  };
}
