/**
 * THE CALLER HOLDS THE BUBBLE, ON THE WEB TOO (FUT-8746).
 *
 * `open`, `onOpen` and `onClose` are now the library's own props, the same on
 * both renderers: the web still hands them to MUI, which asks on a hover or a
 * focus and draws only what `open` says.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Tooltip } from './Tooltip';

afterEach(cleanup);

const HINT = 'Trocar de loja';
/** The bubble itself: MUI marks its popper and the bubble inside it both `role="tooltip"`. */
const bubble = (): HTMLElement | null => document.querySelector<HTMLElement>('.MuiTooltip-tooltip');

describe('Tooltip (web): held by the caller', () => {
  it('asks to open on a hover and draws nothing while `open` stays false', () => {
    const onOpen = vi.fn();
    render(
      <Tooltip title={HINT} open={false} onOpen={onOpen}>
        <button type="button">Loja Centro</button>
      </Tooltip>,
    );
    fireEvent.mouseOver(screen.getByRole('button'));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(bubble()).toBeNull();
  });

  it('draws the bubble while `open` is true and asks to close as the pointer leaves', () => {
    const onClose = vi.fn();
    render(
      <Tooltip title={HINT} open onClose={onClose}>
        <button type="button">Loja Centro</button>
      </Tooltip>,
    );
    expect(bubble()?.textContent).toBe(HINT);
    vi.useFakeTimers();
    try {
      fireEvent.mouseLeave(screen.getByRole('button'));
      act(() => {
        vi.runAllTimers();
      });
    } finally {
      vi.useRealTimers();
    }
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(bubble()?.textContent).toBe(HINT);
  });

  it('stays shut over the panel its button opens, though the hover asked to open it', () => {
    function Trigger(): React.JSX.Element {
      const [hint, setHint] = React.useState(false);
      const [panel, setPanel] = React.useState(false);
      return (
        <Tooltip title={HINT} open={hint && !panel} onOpen={() => setHint(true)} onClose={() => setHint(false)}>
          <button type="button" onClick={() => setPanel((was) => !was)}>
            Loja Centro
          </button>
        </Tooltip>
      );
    }
    vi.useFakeTimers();
    try {
      render(<Trigger />);
      fireEvent.mouseOver(screen.getByRole('button'));
      expect(bubble()?.textContent).toBe(HINT);
      fireEvent.click(screen.getByRole('button'));
      // The bubble fades out: it is gone once its exit has run.
      act(() => {
        vi.runAllTimers();
      });
      expect(bubble()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
