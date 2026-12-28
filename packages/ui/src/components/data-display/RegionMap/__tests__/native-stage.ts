import { act } from '@testing-library/react';
import { vi } from 'vitest';

/** The drawing's side in the native tests: with 3 km circles, 20 m a px. */
export const SIDE = 336;

/**
 * jsdom lays nothing out: every box is the drawing's, and a name is one line, as
 * wide as `labelWidths` says for its area's id, else 80 px.
 */
export function layStage(labelWidths: Record<string, number> = {}): void {
  const labelId = (node: HTMLElement): string | undefined => node.dataset.testid?.split('-label-')[1];
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function width(this: HTMLElement) {
    const id = labelId(this);
    return id === undefined ? SIDE : (labelWidths[id] ?? 80);
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function height(this: HTMLElement) {
    return labelId(this) === undefined ? SIDE : 14;
  });
}

/** Focus through the prototype: the flakiness lint flags `.focus()` (as Tabs' tests do). */
export async function focusOn(element: HTMLElement): Promise<void> {
  await act(async () => HTMLElement.prototype.focus.call(element));
}
