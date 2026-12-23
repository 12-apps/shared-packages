// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ActConfirm } from '../act-confirm';
import { deferred } from './deferred';
import { CONFIRM } from './screen-copy';

/**
 * The confirm step on the web sends once per question, whichever way it is
 * confirmed: the button acts and the form does too, so the two must not add up.
 */

afterEach(cleanup);

const type = (id: string, value: string): void => void fireEvent.change(screen.getByTestId(id), { target: { value } });

function filled() {
  const sent = deferred<{ ok: true }>();
  const onSend = vi.fn(() => sent.promise);
  const onDone = vi.fn();
  render(<ActConfirm title="Refund the card" copy={CONFIRM} onSend={onSend} onDone={onDone} onBack={vi.fn()} />);
  type('terminal-act-reason', 'paid twice');
  type('terminal-act-pin', '1234');
  const answer = async (): Promise<void> => {
    await act(async () => sent.resolve({ ok: true }));
  };
  return { onSend, onDone, answer };
}

describe('Given a reason and a PIN typed in the confirm step', () => {
  it('then one click on the button is one send', async () => {
    const { onSend, onDone, answer } = filled();
    fireEvent.click(screen.getByTestId('terminal-act-confirm'));
    await answer();
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('then the form submitted by Enter in a field is one send', async () => {
    const { onSend, onDone, answer } = filled();
    fireEvent.submit(screen.getByTestId('terminal-act'));
    await answer();
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('then nothing more is sent while the first is on its way', async () => {
    const { onSend, answer } = filled();
    fireEvent.click(screen.getByTestId('terminal-act-confirm'));
    fireEvent.click(screen.getByTestId('terminal-act-confirm'));
    fireEvent.submit(screen.getByTestId('terminal-act'));
    await answer();
    expect(onSend).toHaveBeenCalledTimes(1);
  });
});

it('a message holds nothing to press, so Tab passes it by', async () => {
  render(<ActConfirm title="Refund the card" copy={CONFIRM} onSend={vi.fn()} onDone={vi.fn()} onBack={vi.fn()} />);
  fireEvent.click(screen.getByTestId('terminal-act-confirm'));
  await waitFor(() => expect(screen.getByTestId('terminal-act-problem').getAttribute('tabindex')).toBe('-1'));
});

it('the PIN is masked as it is typed, and the button is the one Enter presses', () => {
  render(<ActConfirm title="Refund the card" copy={CONFIRM} onSend={vi.fn()} onDone={vi.fn()} onBack={vi.fn()} />);
  expect(screen.getByTestId('terminal-act-pin').getAttribute('type')).toBe('password');
  expect(screen.getByTestId('terminal-act-confirm').getAttribute('type')).toBe('submit');
});
