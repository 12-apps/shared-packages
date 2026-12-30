import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { focusByTestId, focusedControl, holdFocusByTestId } from './index';

const button = (id: string): React.ReactElement => <button type="button" data-testid={id} key={id}>{id}</button>;

const HOLD_MS = 1450;

/** Holds the focus where a closing popup would take it back from (FUT-7262). */
describe('holdFocusByTestId (web)', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('waits a moment, focuses, and takes the focus back from what moves it', () => {
    render(<>{button('opener')}{button('go')}</>);
    holdFocusByTestId(['go']);
    vi.advanceTimersByTime(49);
    expect(focusedControl()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(focusedControl()?.testId).toBe('go');
    focusByTestId('opener');
    vi.advanceTimersByTime(100);
    expect(focusedControl()?.testId).toBe('go');
  });

  it('targets the first id drawn, in the order of the list, at each try', () => {
    const page = render(<>{button('second')}</>);
    holdFocusByTestId(['first', 'second']);
    vi.advanceTimersByTime(50);
    expect(focusedControl()?.testId).toBe('second');
    page.rerender(<>{button('second')}{button('first')}</>);
    vi.advanceTimersByTime(100);
    expect(focusedControl()?.testId).toBe('first');
  });

  it('goes on trying while nothing is drawn yet', () => {
    const page = render(<>{button('other')}</>);
    holdFocusByTestId(['late']);
    vi.advanceTimersByTime(1000);
    page.rerender(<>{button('other')}{button('late')}</>);
    vi.advanceTimersByTime(100);
    expect(focusedControl()?.testId).toBe('late');
  });

  it('stops trying once the page is gone', () => {
    render(<>{button('go')}</>);
    const focus = vi.spyOn(screen.getByTestId('go'), 'focus');
    holdFocusByTestId(['go']);
    vi.stubGlobal('document', undefined);
    vi.advanceTimersByTime(HOLD_MS);
    expect(focus).not.toHaveBeenCalled();
  });

  it('does not focus again what already has the focus', () => {
    render(<>{button('go')}</>);
    const focus = vi.spyOn(screen.getByTestId('go'), 'focus');
    holdFocusByTestId(['go']);
    vi.advanceTimersByTime(HOLD_MS);
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('lands on an element that is no control, out of the Tab order', () => {
    render(<div data-testid="card">card</div>);
    holdFocusByTestId(['card']);
    vi.advanceTimersByTime(50);
    expect(focusedControl()?.testId).toBe('card');
    expect(screen.getByTestId('card')).toHaveAttribute('tabindex', '-1');
  });

  it.each([
    ['a key', () => fireEvent.keyDown(document.body, { key: 'Tab' })],
    ['a press', () => fireEvent.pointerDown(document.body)],
  ])('ends for good on %s, even one the page stops', (_, act) => {
    const stop = (event: Event): void => event.stopPropagation();
    render(<>{button('opener')}{button('go')}</>);
    document.body.addEventListener('keydown', stop);
    document.body.addEventListener('pointerdown', stop);
    holdFocusByTestId(['go']);
    vi.advanceTimersByTime(50);
    act();
    document.body.removeEventListener('keydown', stop);
    document.body.removeEventListener('pointerdown', stop);
    focusByTestId('opener');
    vi.advanceTimersByTime(HOLD_MS);
    expect(focusedControl()?.testId).toBe('opener');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('is not ended by a click from code', () => {
    render(<>{button('opener')}{button('go')}</>);
    holdFocusByTestId(['go']);
    fireEvent.click(screen.getByTestId('opener'));
    focusByTestId('opener');
    vi.advanceTimersByTime(50);
    expect(focusedControl()?.testId).toBe('go');
  });

  it('lets go after its last try, and listens to nothing more', () => {
    render(<>{button('opener')}{button('go')}</>);
    const added = vi.spyOn(document, 'addEventListener');
    const removed = vi.spyOn(document, 'removeEventListener');
    holdFocusByTestId(['go']);
    vi.advanceTimersByTime(HOLD_MS - 1);
    focusByTestId('opener');
    vi.advanceTimersByTime(1);
    expect(focusedControl()?.testId).toBe('go');
    focusByTestId('opener');
    vi.advanceTimersByTime(HOLD_MS);
    expect(focusedControl()?.testId).toBe('opener');
    const names = (spy: { mock: { calls: unknown[][] } }): unknown[] =>
      spy.mock.calls.map(([name]) => name).filter((name) => name === 'keydown' || name === 'pointerdown');
    expect(names(added)).toEqual(['keydown', 'pointerdown']);
    expect(names(removed)).toEqual(['keydown', 'pointerdown']);
  });

  it('does nothing for no ids', () => {
    holdFocusByTestId(undefined);
    holdFocusByTestId([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does nothing with no document, and stops quietly when it goes between two tries', () => {
    render(<>{button('go')}</>);
    holdFocusByTestId(['go']);
    vi.stubGlobal('document', undefined);
    holdFocusByTestId(['go']);
    expect(vi.getTimerCount()).toBe(1);
    expect(() => vi.advanceTimersByTime(HOLD_MS)).not.toThrow();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reads an id with a quote or a bracket as it is', () => {
    render(<>{button('a"b]\\c')}</>);
    holdFocusByTestId(['a"b]\\c']);
    vi.advanceTimersByTime(50);
    expect(focusedControl()?.testId).toBe('a"b]\\c');
  });
});

describe('focusedControl (web)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is null when nothing has the focus, and on the server', () => {
    expect(focusedControl()).toBeNull();
    vi.stubGlobal('document', undefined);
    expect(focusedControl()).toBeNull();
  });

  it('says which test id has the focus', () => {
    render(<>{button('go')}</>);
    focusByTestId('go');
    expect(focusedControl()?.testId).toBe('go');
  });

  it('tells a focused control with no test id from a lost focus', () => {
    render(<button type="button" autoFocus>x</button>);
    expect(focusedControl()).not.toBeNull();
    expect(focusedControl()?.testId).toBeUndefined();
  });

  it('counts a control drawn anew with the same id as gone', () => {
    const page = render(<div key="a">{button('go')}</div>);
    focusByTestId('go');
    const used = focusedControl();
    expect(used?.drawn()).toBe(true);
    page.rerender(<div key="b">{button('go')}</div>);
    expect(screen.getByTestId('go')).toBeInTheDocument();
    expect(used?.drawn()).toBe(false);
  });
});
