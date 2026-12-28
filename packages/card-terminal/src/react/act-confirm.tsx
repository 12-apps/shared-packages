'use client';

import { Input } from '@12-apps/ui/form/Input';
import { BoxForm } from '@12-apps/ui/layout/BoxForm';
import { Text } from '@12-apps/ui/typography/Text';
import { useMemo, useState, type JSX } from 'react';

import { ActionButton, ChoiceRow, type ActionPress } from './choice-actions';
import { createConfirmedAct, problemOf, type ConfirmedActAnswer, type ConfirmedActProblem } from './confirmed-act';
import type { ActConfirmCopy } from './copy';
import { Notice } from './notice';

/** The longest reason the host is sent. */
const REASON_MAX = 200;

/**
 * The reason and the PIN that confirm a dangerous act on captured money, and
 * the act sent AT ONCE on confirm — no undo window (owner decision T2 on
 * FUT-4996). The host sends it (`onSend`) through its own permission and PIN
 * gate, and answers ok or its refusal code, which is said here.
 */
export interface ActConfirmProps {
  /** What is being confirmed, as the host words it (the act's own button label). */
  readonly title: string;
  readonly copy: ActConfirmCopy;
  readonly onSend: (input: { reason: string; pin: string }) => Promise<ConfirmedActAnswer>;
  readonly onDone: () => void;
  readonly onBack: () => void;
  readonly dataTestId?: string;
}

type Shown = ConfirmedActProblem | { readonly code: string } | null;

function messageOf(shown: Shown, copy: ActConfirmCopy): string | null {
  if (shown === null) return null;
  if (shown === 'reason') return copy.reasonShort;
  if (shown === 'pin') return copy.pinMissing;
  return copy.refused[shown.code] ?? copy.refused.fallback;
}

export function ActConfirm({ title, copy, onSend, onDone, onBack, dataTestId = 'terminal-act' }: ActConfirmProps): JSX.Element {
  const [reason, setReason] = useState('');
  const [pin, setPin] = useState('');
  const [shown, setShown] = useState<Shown>(null);
  const [sending, setSending] = useState(false);
  const act = useMemo(() => createConfirmedAct<'act'>({ send: ({ reason: why, pin: secret }) => onSend({ reason: why, pin: secret }) }), [onSend]);

  const confirm = async (): Promise<void> => {
    const problem = problemOf(reason, pin);
    if (problem !== null) return setShown(problem);
    setSending(true);
    try {
      const answer = await act.confirm({ act: 'act', reason, pin });
      if (answer.ok) return onDone();
      setShown('problem' in answer ? answer.problem : { code: answer.code });
    } catch {
      setShown({ code: 'fallback' });
    } finally {
      setSending(false);
    }
  };

  // Pressed on a device, pressed or Enter in a browser: one path, and never twice.
  const submit = (event: ActionPress): void => {
    event.preventDefault();
    if (!sending) void confirm();
  };

  const message = messageOf(shown, copy);
  return (
    <BoxForm noValidate gap={1.5} dataTestId={dataTestId} onSubmit={submit}>
      <Text weight="bold">{title}</Text>
      <Input
        label={copy.reasonLabel}
        helperText={copy.reasonHint}
        value={reason}
        onChange={(event) => setReason(event.target.value.slice(0, REASON_MAX))}
        maxLength={REASON_MAX}
        dataTestId={`${dataTestId}-reason`}
        // The act opens on its first question; a point of sale is driven from the keyboard.
        autoFocus
        size="sm"
        fullWidth
      />
      <Input
        label={copy.pinLabel}
        type="password"
        inputMode="numeric"
        autoComplete="off"
        value={pin}
        onChange={(event) => setPin(event.target.value)}
        dataTestId={`${dataTestId}-pin`}
        size="sm"
        fullWidth
      />
      {message === null ? null : (
        <Notice variant="warning" dataTestId={`${dataTestId}-problem`}>
          {message}
        </Notice>
      )}
      <ChoiceRow>
        <ActionButton rank="primary" type="submit" onClick={submit} disabled={sending} dataTestId={`${dataTestId}-confirm`}>
          {copy.confirm}
        </ActionButton>
        <ActionButton rank="secondary" onClick={onBack} disabled={sending} dataTestId={`${dataTestId}-back`}>
          {copy.back}
        </ActionButton>
      </ChoiceRow>
    </BoxForm>
  );
}
