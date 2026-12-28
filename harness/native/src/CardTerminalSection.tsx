import {
  ActConfirm,
  ElsewhereForm,
  OverCaptureChoice,
  ReceivedTwiceBand,
  RecoveredCaptures,
  TerminalWait,
  startChargeRun,
  useChargeFlow,
  type ChargeRun,
  type HeldCapture,
  type TerminalPort,
} from '@12-apps/card-terminal/react';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { CONFIRM, ELSEWHERE, OVER, RECOVERED, TWICE, WAIT } from './card-terminal-copy';
import { Section } from './Section';

/**
 * The charge screens of `@12-apps/card-terminal/react` (FUT-7302), from the
 * PUBLISHED tarball: the same files the web hosts draw, resolved by Metro
 * through `@12-apps/ui`'s native pieces. One fake terminal takes every charge,
 * so the wait stands at "waiting for the card"; the other is down.
 */

const money = (cents: number): string => '$' + (cents / 100).toFixed(2);
const nameOf = (tender: string): string => tender.toLowerCase();
const nothing = (): void => undefined;
const refuse = async () => ({ ok: false as const, code: 'DANGER_PIN_REQUIRED' });

const TENDERS = [
  { id: 'CASH', name: 'cash' },
  { id: 'VOUCHER', name: 'voucher' },
];
const HELD: readonly HeldCapture[] = [
  { transactionCode: 'TX-1', kind: 'CREDIT', amountCents: 3200, capturedAt: '2026-11-14T17:31:00.000Z', deviceId: 'dev-1' },
];
const NONE_TYPED: ReadonlySet<string> = new Set<string>();

const terminal = (down: boolean): TerminalPort => ({
  state: async () => ({ listening: [], terminals: [] }),
  charge: async () => (down ? { ok: false, code: 'NOT_CONNECTED' } : { ok: true, chargeId: 'ch-1', deviceId: 'dev-1' }),
  cancel: async () => 'SENT',
  onEvent: () => nothing,
});

const startRun = (down: boolean): ChargeRun =>
  startChargeRun({
    port: terminal(down),
    split: { legs: [{ tender: 'DEBIT', amountCents: 2000 }, { tender: 'PIX' }], changeCents: 0 },
    totalCents: 4600,
    link: { known: true, terminals: 1 },
    saleRef: down ? 'harness-down' : 'harness',
    operator: 'harness',
    onReady: nothing,
    onNotice: nothing,
  });

function Wait({ down, testId }: { down: boolean; testId: string }): React.JSX.Element | null {
  const [run] = React.useState(() => startRun(down));
  const flow = useChargeFlow(run);
  if (flow === null) return null;
  return (
    <TerminalWait
      flow={flow}
      run={run}
      provider="Acquirer"
      tenders={TENDERS}
      tenderName={nameOf}
      money={money}
      copy={WAIT}
      elsewhereCopy={ELSEWHERE}
      dataTestId={testId}
    />
  );
}

export function CardTerminalSection(): React.JSX.Element {
  const [sent, setSent] = React.useState('none');
  const [manual, setManual] = React.useState('none');
  const [selected, setSelected] = React.useState<string[]>([]);
  const send = (input: { reason: string; pin: string }) => {
    setSent([input.reason, input.pin.length].join(' '));
    return refuse();
  };
  return (
    <Section title="Card terminal: the charge screens" testID="section-card-terminal">
      <Wait down={false} testId="terminal-wait" />
      <Wait down testId="charge-down" />
      <ActConfirm title="Refund the card" copy={CONFIRM} onSend={send} onDone={nothing} onBack={nothing} />
      <Text testID="charge-sent">{sent}</Text>
      <ReceivedTwiceBand money="$32.00" copy={TWICE} confirmCopy={CONFIRM} onAct={refuse} onDone={nothing} />
      <OverCaptureChoice
        excess="$2.00"
        refund="$34.00"
        charge="$32.00"
        buyer="Ana"
        copy={OVER}
        confirmCopy={CONFIRM}
        onAct={refuse}
        onDone={nothing}
      />
      <RecoveredCaptures
        captures={HELD}
        dueCents={3200}
        typedCodes={NONE_TYPED}
        selected={selected}
        onChange={(codes) => setSelected([...codes])}
        copy={RECOVERED}
        money={money}
        time={() => '14:31'}
        methodName={nameOf}
      />
      <ElsewhereForm
        via="OTHER_MACHINE"
        money="$46.00"
        preselected="DEBIT"
        methodName={nameOf}
        copy={ELSEWHERE}
        onConfirm={(how, method) => setManual([how.via, method].join(' '))}
        onBack={nothing}
      />
      <Text testID="charge-manual">{manual}</Text>
    </Section>
  );
}
