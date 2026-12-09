// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AttentionDock } from '../react';

/**
 * An opened dock covers no control of the page (ADR 0121, U5): it moves itself once, along its edge, to the
 * nearest height where no part of it is over a control. jsdom lays nothing out, so the boxes are stubbed: the dock's
 * button is a 64px disc at top 300, and one page control fills the band `taken` (top..bottom).
 */
function stage(taken: { top: number; bottom: number } | null) {
  if (taken) document.body.appendChild(document.createElement('button')).dataset.testid = 'page-control';
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const live = this as HTMLElement;
    if (live.closest('[data-testid="attention-dock"]')) {
      return { top: 300, bottom: 364, left: 900, right: 964, width: 64, height: 64 } as DOMRect;
    }
    if (live.dataset.testid === 'page-control' && taken) {
      return { top: taken.top, bottom: taken.bottom, left: 880, right: 980, width: 100, height: taken.bottom - taken.top } as DOMRect;
    }
    return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 } as DOMRect;
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

function dock(onClear?: (p: unknown) => void) {
  return render(
    <AttentionDock position={{ side: 'right', y: 0.5 }} onMove={() => undefined} onClear={onClear}>
      <button type="button">Fila</button>
    </AttentionDock>,
  );
}

describe('the opened dock keeps off the page controls', () => {
  it('stays where it is when nothing under it is a control', () => {
    stage(null);
    const onClear = vi.fn();
    dock(onClear);
    expect(onClear).not.toHaveBeenCalled();
  });

  it('moves along its edge to a height with no control under any part of it', () => {
    stage({ top: 280, bottom: 380 });
    const onClear = vi.fn();
    dock(onClear);
    expect(onClear).toHaveBeenCalled();
    const spot = onClear.mock.calls[0]?.[0] as { side: string; y: number };
    expect(spot.side).toBe('right');
    const top = spot.y * (window.innerHeight - 80) + 8;
    expect(top + 64 <= 280 || top >= 380).toBe(true);
  });

  it('does nothing without a handler, so a dock a host places itself stays put', () => {
    stage({ top: 280, bottom: 380 });
    expect(() => dock()).not.toThrow();
  });
});
