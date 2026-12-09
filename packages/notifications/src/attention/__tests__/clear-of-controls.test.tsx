// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AttentionDock } from '../react';

/**
 * An opened dock covers no control of the page (ADR 0121, U5): it moves itself once, along its edge, to a height
 * where nothing under its drawn parts is a control. jsdom lays nothing out, so the boxes and the hit test are
 * stubbed: a row of controls fills the band `taken` (top..bottom) and the rest of the page is plain.
 */
function stage(taken: { top: number; bottom: number } | null) {
  const control = document.createElement('button');
  document.body.appendChild(control);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const live = this as HTMLElement;
    if (live.dataset.testid === 'attention-dock' || live.closest('[data-testid="attention-dock"]')) {
      return { top: 300, bottom: 364, left: 900, right: 964, width: 64, height: 64 } as DOMRect;
    }
    return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 } as DOMRect;
  });
  document.elementsFromPoint = (_x: number, y: number): Element[] =>
    taken && y >= taken.top && y <= taken.bottom ? [control] : [document.body];
  return control;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

function dock(onClear: (p: unknown) => void) {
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
    // 300 is covered; the nearest clear height puts the 64px box wholly outside the 280..380 band.
    const top = spot.y * (window.innerHeight - 80) + 8;
    // Sampled on a 5x5 grid, so a part may graze the band by up to a tenth of its height (6px).
    expect(top + 64 < 286 || top > 374).toBe(true);
  });

  it('does nothing without a handler, so a dock a host places itself stays put', () => {
    stage({ top: 280, bottom: 380 });
    expect(() => render(<AttentionDock position={{ side: 'right', y: 0.5 }} onMove={() => undefined}><button type="button">x</button></AttentionDock>)).not.toThrow();
  });
});
