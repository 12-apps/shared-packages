import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ActConfirm } from '../act-confirm';
import type { ActConfirmCopy } from '../copy';

/**
 * The charge's screens through `@12-apps/ui`'s NATIVE pieces (the
 * `react-native` export condition), drawn by react-native-web.
 */

const COPY: ActConfirmCopy = {
  reasonLabel: 'Reason',
  reasonHint: 'At least 3 characters',
  reasonShort: 'Say why',
  pinLabel: 'PIN',
  pinMissing: 'Type the PIN',
  confirm: 'Confirm',
  back: 'Back',
  refused: { WRONG_PIN: 'Wrong PIN', fallback: 'Try again' },
};

/** No class of the web renderer: the native pieces drew this. */
const expectNoWebRenderer = (root: HTMLElement): void => expect(root.innerHTML).not.toContain('Mui');

const type = (id: string, value: string): void => void fireEvent.change(screen.getByTestId(id), { target: { value } });

describe('the confirm step on native', () => {
  const mount = (onSend: (input: { reason: string; pin: string }) => Promise<{ ok: true } | { ok: false; code: string }>) => {
    const onDone = vi.fn();
    const onBack = vi.fn();
    const view = render(<ActConfirm title="Refund the card" copy={COPY} onSend={onSend} onDone={onDone} onBack={onBack} />);
    return { ...view, onDone, onBack };
  };

  it('is drawn by the native pieces', () => {
    const { container } = mount(async () => ({ ok: true }));
    expect(screen.getByText('Refund the card')).toBeTruthy();
    expectNoWebRenderer(container);
  });

  it('sends the reason and the PIN once, however often it is pressed', async () => {
    let answer: (value: { ok: true }) => void = () => undefined;
    const onSend = vi.fn(() => new Promise<{ ok: true }>((resolve) => { answer = resolve; }));
    const { onDone } = mount(onSend);
    type('terminal-act-reason', 'x'.repeat(250));
    type('terminal-act-pin', '1234');

    fireEvent.click(screen.getByTestId('terminal-act-confirm'));
    fireEvent.click(screen.getByTestId('terminal-act-confirm'));
    await act(async () => answer({ ok: true }));

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledWith({ reason: 'x'.repeat(200), pin: '1234' });
  });

  it('says a refusal and stays, and Back leaves', async () => {
    const { onDone, onBack } = mount(async () => ({ ok: false, code: 'WRONG_PIN' }));
    type('terminal-act-reason', 'paid twice');
    type('terminal-act-pin', '0000');
    fireEvent.click(screen.getByTestId('terminal-act-confirm'));

    expect(await screen.findByText('Wrong PIN')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('terminal-act-back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
