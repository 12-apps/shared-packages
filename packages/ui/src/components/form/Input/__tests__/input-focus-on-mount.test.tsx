/**
 * `focusOnMount` TAKES THE FOCUS ONCE, EVEN WHILE THE FIELD CANNOT HAVE IT YET (FUT-8746).
 *
 * In a sheet that is still sliding in, the browser refuses the focus, and
 * `autoFocus` asks only once. `focusOnMount` asks frame after frame until the
 * field has it once, then never again, so a focus moved away is not taken back.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FOCUS_ON_MOUNT_TRIES } from '../../../../platform/focus-on-mount';
import { Input } from '../Input';

/** The frames a browser would draw, run one at a time by the test. */
let frames: FrameRequestCallback[] = [];
const runFrame = (): void => {
  const due = frames;
  frames = [];
  act(() => due.forEach((frame) => frame(0)));
};

beforeEach(() => {
  frames = [];
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => frames.push(frame));
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
    frames = [];
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Input (web): focusOnMount', () => {
  it('puts the caret in the field as it mounts', () => {
    render(<Input label="Buscar" dataTestId="search" focusOnMount />);
    expect(document.activeElement).toBe(screen.getByTestId('search'));
    expect(frames).toHaveLength(0);
  });

  it('asks again each frame while the focus is refused, and stops once it has it', () => {
    let refused = 3;
    const focus = HTMLElement.prototype.focus;
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement) {
      if (refused > 0) {
        refused -= 1;
        return;
      }
      focus.call(this);
    });
    render(<Input label="Buscar" dataTestId="search" focusOnMount />);
    const field = screen.getByTestId('search');
    expect(document.activeElement).not.toBe(field);
    runFrame();
    runFrame();
    runFrame();
    expect(document.activeElement).toBe(field);
    expect(frames).toHaveLength(0);
  });

  it(`gives up after ${FOCUS_ON_MOUNT_TRIES} tries`, () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(() => undefined);
    render(<Input label="Buscar" dataTestId="search" focusOnMount />);
    for (let frame = 0; frame < FOCUS_ON_MOUNT_TRIES + 5; frame += 1) runFrame();
    expect(focus).toHaveBeenCalledTimes(FOCUS_ON_MOUNT_TRIES);
  });

  it('never takes the focus back once it had it', () => {
    render(
      <>
        <Input label="Buscar" dataTestId="search" focusOnMount />
        <button type="button">Fechar</button>
      </>,
    );
    screen.getByRole('button').focus();
    runFrame();
    expect(document.activeElement).toBe(screen.getByRole('button'));
  });

  it('takes no focus without it, and leaves no attribute on the input', () => {
    render(<Input label="Buscar" dataTestId="search" />);
    expect(document.activeElement).toBe(document.body);
    render(<Input label="Nome" dataTestId="name" focusOnMount />);
    expect(screen.getByTestId('name').hasAttribute('focusonmount')).toBe(false);
  });

  it('still hands the input to the caller ref and inputRef', () => {
    const ref = React.createRef<HTMLInputElement>();
    const inputRef = React.createRef<HTMLInputElement>();
    render(<Input label="Buscar" dataTestId="search" ref={ref} inputRef={inputRef} focusOnMount />);
    expect(ref.current).toBe(screen.getByTestId('search'));
    expect(inputRef.current).toBe(screen.getByTestId('search'));
  });
});
