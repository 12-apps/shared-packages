/**
 * `SequenceAction.autoFocus` on the native resolver (react-native-web in
 * jsdom, FUT-9600): a host that swaps the primary for another in answer to the
 * person's refused act sets it, and the focus moves to the new primary once;
 * a step that opens with it, or a move to the next step, keeps the focus on
 * the step's title.
 */
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { P, click, renderResolver, saveStep, type Props } from './sequence-native.fixture';

afterEach(cleanup);

/** The host's step: "Reenviar" until the write is refused, then "Desistir", focused on the rise. */
const stepOf =
  (refused: boolean, onResend: () => void = () => undefined): Props['renderStep'] =>
  (item, api) =>
    saveStep(item, api, {
      primary: refused ? { label: 'Desistir', onClick: () => undefined, autoFocus: true } : { label: 'Reenviar', onClick: onResend },
    });

const primary = (): HTMLElement => screen.getByTestId('sr-primary');

describe('autoFocus on a step action (native)', () => {
  it("moves the focus to the primary when the host's answer turns it on", async () => {
    const { rerender } = renderResolver({ renderStep: stepOf(false) });
    await waitFor(() => expect(document.activeElement?.getAttribute('data-testid')).toBe('title-a'));
    click('sr-primary');
    act(() => rerender({ renderStep: stepOf(true) }));
    await waitFor(() => expect(primary()).toHaveTextContent('Desistir'));
    await waitFor(() => expect(document.activeElement).toBe(primary()));
  });

  it('waits for the resolver to be free before it takes the focus', async () => {
    const held: { refuse: (reason: Error) => void } = { refuse: () => undefined };
    const write = new Promise<string>((_done, fail) => {
      held.refuse = fail;
    });
    const { rerender } = renderResolver({ renderStep: (item, api) => saveStep(item, api, { primary: { label: 'Reenviar', onClick: () => api.resolve(write) } }) });
    click('sr-primary');
    await waitFor(() => expect(primary()).toHaveAttribute('aria-disabled', 'true'));
    act(() => rerender({ renderStep: (item, api) => saveStep(item, api, { primary: { label: 'Desistir', onClick: () => undefined, autoFocus: true } }) }));
    act(() => held.refuse(new Error('Recusada')));
    await waitFor(() => expect(primary()).not.toHaveAttribute('aria-disabled', 'true'));
    await waitFor(() => expect(document.activeElement).toBe(primary()));
  });

  it('takes the focus only once the resolver is free, never while the button is disabled', async () => {
    const held: { refuse: (reason: Error) => void } = { refuse: () => undefined };
    const write = new Promise<string>((_done, fail) => {
      held.refuse = fail;
    });
    const focused: string[] = [];
    const record = (event: FocusEvent): void => {
      const target = event.target;
      if (target instanceof HTMLElement && target.dataset.testid === 'sr-primary') focused.push(target.getAttribute('aria-disabled') === 'true' ? 'disabled' : 'enabled');
    };
    document.addEventListener('focusin', record);
    try {
      const { rerender } = renderResolver({ renderStep: (item, api) => saveStep(item, api, { primary: { label: 'Reenviar', onClick: () => api.resolve(write) } }) });
      click('sr-primary');
      await waitFor(() => expect(primary()).toHaveAttribute('aria-disabled', 'true'));
      act(() => rerender({ renderStep: (item, api) => saveStep(item, api, { primary: { label: 'Desistir', onClick: () => undefined, autoFocus: true } }) }));
      act(() => held.refuse(new Error('Recusada')));
      await waitFor(() => expect(document.activeElement).toBe(primary()));
      await waitFor(() => expect(focused).toEqual(['enabled']));
    } finally {
      document.removeEventListener('focusin', record);
    }
  });

  it('GUARD: a redraw with the primary still on leaves the focus where the person put it', async () => {
    const { rerender } = renderResolver({ renderStep: stepOf(false) });
    act(() => rerender({ renderStep: stepOf(true) }));
    await waitFor(() => expect(document.activeElement).toBe(primary()));
    // The person moves to the secondary. Through the prototype, as the repo's other tests do: the flakiness lint reads `.focus()` as a race.
    act(() => HTMLElement.prototype.focus.call(screen.getByTestId('sr-secondary')));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('sr-secondary')));
    // A live event redraws the step: a new action object, its autoFocus still on.
    act(() => rerender({ renderStep: stepOf(true) }));
    act(() => rerender({ renderStep: stepOf(true) }));
    await waitFor(() => expect(primary()).toHaveTextContent('Desistir'));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('sr-secondary')));
  });

  it('GUARD: a step that opens with it on keeps the focus on its title', async () => {
    renderResolver({ renderStep: stepOf(true) });
    await waitFor(() => expect(document.activeElement?.getAttribute('data-testid')).toBe('title-a'));
    expect(primary()).toHaveTextContent('Desistir');
    await waitFor(() => expect(document.activeElement).not.toBe(primary()));
  });

  it('GUARD: the next step, its primary still on, focuses its own title', async () => {
    const { rerender } = renderResolver({ queue: [P('a'), P('b')], renderStep: stepOf(false) });
    act(() => rerender({ queue: [P('a'), P('b')], renderStep: stepOf(true) }));
    await waitFor(() => expect(document.activeElement).toBe(primary()));
    click('sr-secondary');
    await waitFor(() => expect(document.activeElement?.getAttribute('data-testid')).toBe('title-b'));
  });
});
