import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ActConfirm } from '../act-confirm';
import { startChargeRun } from '../charge-run';
import { ElsewhereForm } from '../elsewhere-form';
import { OverCaptureChoice, ReceivedTwiceBand } from '../money-choices';
import { RecoveredCaptures } from '../recovered-captures';
import { TerminalWait } from '../terminal-wait';
import { deferred } from './deferred';
import { fakeTerminal, settle } from './fake-port';
import { CONFIRM, ELSEWHERE, OVER, RECOVERED, TWICE, WAIT, money, tenderName } from './screen-copy';

/**
 * The charge's screens through `@12-apps/ui`'s NATIVE pieces (the
 * `react-native` export condition), drawn by react-native-web.
 */

/** No class of the web renderer: the native pieces drew this. */
const expectNoWebRenderer = (root: HTMLElement): void => expect(root.innerHTML).not.toContain('Mui');

const type = (id: string, value: string): void => void fireEvent.change(screen.getByTestId(id), { target: { value } });

describe('the confirm step on native', () => {
  const mount = (onSend: (input: { reason: string; pin: string }) => Promise<{ ok: true } | { ok: false; code: string }>) => {
    const onDone = vi.fn();
    const onBack = vi.fn();
    const view = render(<ActConfirm title="Refund the card" copy={CONFIRM} onSend={onSend} onDone={onDone} onBack={onBack} />);
    return { ...view, onDone, onBack };
  };

  it('is drawn by the native pieces', () => {
    const { container } = mount(async () => ({ ok: true }));
    expect(screen.getByText('Refund the card')).toBeTruthy();
    expectNoWebRenderer(container);
  });

  it('masks the PIN as it is typed', () => {
    mount(async () => ({ ok: true }));
    expect(screen.getByTestId('terminal-act-pin').getAttribute('type')).toBe('password');
  });

  it('sends the reason and the PIN once, however often it is pressed', async () => {
    const sent = deferred<{ ok: true }>();
    const onSend = vi.fn(() => sent.promise);
    const { onDone } = mount(onSend);
    type('terminal-act-reason', 'x'.repeat(250));
    type('terminal-act-pin', '1234');

    fireEvent.click(screen.getByTestId('terminal-act-confirm'));
    fireEvent.click(screen.getByTestId('terminal-act-confirm'));
    await act(async () => sent.resolve({ ok: true }));

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledWith({ reason: 'x'.repeat(200), pin: '1234' });
  });

  it('says a refusal and stays, and Back leaves', async () => {
    const { onDone, onBack } = mount(async () => ({ ok: false, code: 'DANGER_PIN_REQUIRED' }));
    type('terminal-act-reason', 'paid twice');
    type('terminal-act-pin', '0000');
    fireEvent.click(screen.getByTestId('terminal-act-confirm'));

    expect(await screen.findByText('Wrong PIN')).toBeTruthy();
    // It holds nothing to press, so the focus passes it by.
    await waitFor(() => expect(screen.getByTestId('terminal-act-problem').getAttribute('tabindex')).toBe('-1'));
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('terminal-act-back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('money that needs an answer, on native', () => {
  it('received twice: asks to confirm the act pressed, and Back returns to the choice', () => {
    const { container } = render(<ReceivedTwiceBand money="$32.00" copy={TWICE} confirmCopy={CONFIRM} onAct={vi.fn()} onDone={vi.fn()} />);
    expect(screen.getByText('Paid twice: $32.00')).toBeTruthy();

    fireEvent.click(screen.getByTestId('terminal-received-twice-give-back'));
    expect(screen.getByTestId('terminal-received-twice-confirm-pin')).toBeTruthy();
    expectNoWebRenderer(container);

    fireEvent.click(screen.getByTestId('terminal-received-twice-confirm-back'));
    expect(screen.getByTestId('terminal-received-twice-refund-card')).toBeTruthy();
  });

  it('over the total: sends the act pressed with its reason and PIN', async () => {
    const onAct = vi.fn(async () => ({ ok: true as const }));
    const onDone = vi.fn();
    const { container } = render(
      <OverCaptureChoice excess="$2.00" refund="$34.00" charge="$32.00" buyer="Ana" copy={OVER} confirmCopy={CONFIRM} onAct={onAct} onDone={onDone} />,
    );
    expect(screen.getByText('Keep $2.00 for Ana')).toBeTruthy();
    expectNoWebRenderer(container);

    fireEvent.click(screen.getByTestId('terminal-over-capture-refund-and-charge'));
    type('terminal-over-capture-confirm-reason', 'typed wrong');
    type('terminal-over-capture-confirm-pin', '1234');
    fireEvent.click(screen.getByTestId('terminal-over-capture-confirm-confirm'));

    await waitFor(() => expect(onDone).toHaveBeenCalledWith('refund-and-charge'));
    expect(onAct).toHaveBeenCalledTimes(1);
  });

  it('recovered on load: ticks what fits and hears a tick taken off', async () => {
    const held = { transactionCode: 'TX-1', kind: 'CREDIT', amountCents: 3200, capturedAt: '2026-11-14T17:31:00.000Z', deviceId: 'dev-1' } as const;
    const onChange = vi.fn();
    const props = { captures: [held], dueCents: 3200, typedCodes: new Set<string>(), onChange, copy: RECOVERED, money, time: () => '14:31', methodName: tenderName };
    const { container, rerender } = render(<RecoveredCaptures {...props} selected={[]} />);
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(['TX-1']));
    expect(screen.getByTestId('terminal-recovered-TX-1-amount').textContent).toBe('$32.00');
    expectNoWebRenderer(container);

    rerender(<RecoveredCaptures {...props} selected={['TX-1']} />);
    fireEvent.click(screen.getByTestId('terminal-recovered-TX-1'));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('recovered on load: a long method name never squeezes the amount', () => {
    const held = { transactionCode: 'TX-1', kind: 'CREDIT', amountCents: 3200, capturedAt: '2026-11-14T17:31:00.000Z', deviceId: 'dev-1' } as const;
    render(
      <RecoveredCaptures
        captures={[held]}
        dueCents={3200}
        typedCodes={new Set<string>()}
        selected={['TX-1']}
        onChange={vi.fn()}
        copy={RECOVERED}
        money={money}
        time={() => '14:31'}
        methodName={() => 'Corporate credit card on the rented counter machine'}
      />,
    );
    const holder = screen.getByTestId('terminal-recovered-TX-1-amount').parentElement as HTMLElement;
    expect(holder.textContent).toBe('$32.00');
    expect(getComputedStyle(holder).flexShrink).toBe('0');
  });
});

describe('the manual leg on native', () => {
  it('records the method pressed', () => {
    const onConfirm = vi.fn();
    const { container } = render(
      <ElsewhereForm via="OTHER_MACHINE" money="$46.00" preselected="DEBIT" methodName={tenderName} copy={ELSEWHERE} onConfirm={onConfirm} onBack={vi.fn()} />,
    );
    expectNoWebRenderer(container);
    fireEvent.click(screen.getByTestId('terminal-elsewhere-method-CREDIT'));
    fireEvent.click(screen.getByTestId('terminal-elsewhere-confirm'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith({ via: 'OTHER_MACHINE' }, 'CREDIT');
  });
});

describe('the wait on native', () => {
  const wait = async (answers: { ok: false; code: 'NOT_CONNECTED' }[], nameOf = tenderName) => {
    const port = fakeTerminal();
    port.pushAnswers = answers;
    const onReady = vi.fn();
    const split = { legs: [{ tender: 'DEBIT', amountCents: 2000 }, { tender: 'PIX' }], changeCents: 0 };
    const run = startChargeRun({ port, split, totalCents: 4600, link: { known: true, terminals: 1 }, saleRef: 's', operator: 'o', onReady, onNotice: vi.fn() });
    await settle();
    return render(<TerminalWait flow={run.current()} run={run} provider="Acquirer" tenders={[{ id: 'CASH', name: 'cash' }]} tenderName={nameOf} money={money} copy={WAIT} elsewhereCopy={ELSEWHERE} />);
  };

  it('shows the leg on the terminal, its amount, and the other leg', async () => {
    const { container } = await wait([]);
    expect(screen.getByTestId('terminal-wait-title').textContent).toBe('Waiting for the card');
    expect(screen.getByTestId('terminal-wait-amount').textContent).toBe('$20.00');
    expect(screen.getByTestId('terminal-wait-part').textContent).toBe('Part 1 of 2 · $26.00 after');
    expect(screen.getByText('pix')).toBeTruthy();
    fireEvent.click(screen.getByTestId('terminal-wait-other'));
    // Each tender fills its column, as on the web.
    expect(getComputedStyle(screen.getByTestId('terminal-wait-other-CASH')).alignSelf).toBe('stretch');
    expectNoWebRenderer(container);
  });

  it('keeps the amount of another leg whole beside a long method name', async () => {
    const name = 'Corporate credit card on the rented counter machine';
    await wait([], () => name);
    const amount = screen.getByText('$26.00').parentElement as HTMLElement;
    expect(amount.textContent).toBe('$26.00');
    expect(getComputedStyle(amount).flexShrink).toBe('0');
    // The name gives way instead, and wraps.
    const words = screen.getByText(name).parentElement as HTMLElement;
    expect(words.textContent).toBe(name);
    expect(getComputedStyle(words).flexShrink).toBe('1');
    expect(getComputedStyle(words).minWidth).toBe('0px');
  });

  it('offers the manual exits when the terminal is down, and opens the form', async () => {
    const { container } = await wait([{ ok: false, code: 'NOT_CONNECTED' }]);
    fireEvent.click(screen.getByTestId('terminal-wait-other-machine'));
    expect(screen.getByTestId('terminal-wait-elsewhere-confirm')).toBeTruthy();
    expectNoWebRenderer(container);
  });
});
