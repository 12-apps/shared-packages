/**
 * `focusOnMount` TAKES THE FOCUS ONCE, EVEN WHILE THE FIELD CANNOT HAVE IT YET (FUT-8746).
 *
 * In a sheet that is still sliding in, the browser refuses the focus, and
 * `autoFocus` asks only once. `focusOnMount` asks frame after frame until the
 * field has it once, then never again, so a focus moved away is not taken back.
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FOCUS_ON_MOUNT_TRIES } from '../../../../platform/focus-on-mount';
import { Input } from '../Input';

/** Draws one frame: the frames are faked, so the test decides when each one comes. */
const nextFrame = (): void => {
  act(() => {
    vi.advanceTimersByTime(16);
  });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** A focus the browser refuses `times` times before it gives it. */
const refuseFocus = (times: number) => {
  const give = HTMLElement.prototype.focus;
  const focus = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement) {
    give.call(this);
  });
  for (let refusal = 0; refusal < times; refusal += 1) focus.mockImplementationOnce(() => undefined);
  return focus;
};

describe('Input (web): focusOnMount', () => {
  it('puts the caret in the field as it mounts', async () => {
    render(<Input label="Buscar" dataTestId="search" focusOnMount />);
    await waitFor(() => expect(screen.getByTestId('search')).toHaveFocus());
    expect(vi.getTimerCount()).toBe(0);
  });

  it('asks again each frame while the focus is refused, and stops once it has it', async () => {
    const focus = refuseFocus(3);
    render(<Input label="Buscar" dataTestId="search" focusOnMount />);
    const field = screen.getByTestId('search');
    await waitFor(() => expect(field).not.toHaveFocus());
    nextFrame();
    nextFrame();
    nextFrame();
    await waitFor(() => expect(field).toHaveFocus());
    expect(focus).toHaveBeenCalledTimes(4);
    expect(vi.getTimerCount()).toBe(0);
  });

  it(`gives up after ${FOCUS_ON_MOUNT_TRIES} tries`, () => {
    const focus = refuseFocus(FOCUS_ON_MOUNT_TRIES + 10);
    render(<Input label="Buscar" dataTestId="search" focusOnMount />);
    for (let frame = 0; frame < FOCUS_ON_MOUNT_TRIES + 5; frame += 1) nextFrame();
    expect(focus).toHaveBeenCalledTimes(FOCUS_ON_MOUNT_TRIES);
  });

  it('never asks again once it had the focus, so a focus moved away stays away', () => {
    const focus = refuseFocus(0);
    render(<Input label="Buscar" dataTestId="search" focusOnMount />);
    for (let frame = 0; frame < 5; frame += 1) nextFrame();
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('takes no focus without it, and leaves no attribute on the input', async () => {
    const focus = refuseFocus(0);
    render(<Input label="Buscar" dataTestId="search" />);
    await waitFor(() => expect(screen.getByTestId('search')).not.toHaveFocus());
    expect(focus).not.toHaveBeenCalled();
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
