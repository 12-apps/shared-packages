import { vi } from 'vitest';

/** The drawing's side in the native tests: with 3 km circles, 20 m a px. */
export const SIDE = 336;

/** The widths of the names over the drawing, by area id; the rest are 80 px. */
let widths: Record<string, number> = {};

/** jsdom lays nothing out: every box is the drawing's, and a name is one line. */
export function layStage(labelWidths: Record<string, number> = {}): void {
  widths = labelWidths;
  const labelId = (node: HTMLElement): string | undefined => node.dataset.testid?.split('-label-')[1];
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function width(this: HTMLElement) {
    const id = labelId(this);
    return id === undefined ? SIDE : (widths[id] ?? 80);
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function height(this: HTMLElement) {
    return labelId(this) === undefined ? SIDE : 14;
  });
}
