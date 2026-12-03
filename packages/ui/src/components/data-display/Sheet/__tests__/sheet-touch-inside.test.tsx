/**
 * A touch inside an open swipeable sheet must not throw (FUT-4664).
 *
 * MUI's SwipeableDrawer listens for `touchstart` on the document and, while the
 * drawer is open, asks `paperRef.current.contains(target)`. It sets that ref by
 * forking `PaperProps.ref` into `slotProps.paper` — merged under the caller's
 * own paper props, so the sheet's `ref` there replaced the fork and `paperRef`
 * stayed undefined. Every touch inside the panel then threw "Cannot read
 * properties of undefined (reading 'contains')": swipe handling died and
 * Sentry took one error per tap (PALADIRA-STORE-FRONTEND-9, -E).
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Sheet } from '../Sheet';

afterEach(cleanup);

/** A touch on `target`; returns what dispatch threw, if anything (a listener's own throw is reported, not thrown). */
function touchStartOn(target: Element): unknown {
  try {
    act(() => {
      fireEvent.touchStart(target, { touches: [{ clientX: 40, clientY: 600, pageX: 40, pageY: 600 }] });
    });
    return null;
  } catch (error) {
    return error;
  }
}

describe('Sheet touch inside an open swipeable sheet', () => {
  it('does not throw when a touch starts inside the panel', () => {
    // jsdom catches a listener's throw and reports it through its virtual
    // console, which Vitest's environment prints with console.error.
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <Sheet open position="bottom" swipeable dataTestId="sheet">
        <button type="button">Descrição</button>
      </Sheet>,
    );
    const thrown = touchStartOn(screen.getByRole('button', { name: 'Descrição' }));
    const reported = consoleError.mock.calls.flat().map(String).filter((line) => line.includes('contains'));
    consoleError.mockRestore();

    expect(thrown).toBeNull();
    expect(reported).toEqual([]);
  });

  it('still renders the click catcher that closes the sheet on an outside tap', () => {
    render(
      <Sheet open position="bottom" swipeable dataTestId="sheet">
        Body
      </Sheet>,
    );
    expect(screen.getByTestId('sheet-click-catcher')).toBeInTheDocument();
  });
});
