'use client';

import { Box } from '@12-apps/ui/layout/Box';
import { useRef, useState, type JSX, type ReactNode } from 'react';

import { ActConfirm } from './act-confirm';
import { ActionButton, ChoiceRow } from './choice-actions';
import type { ConfirmedActAnswer } from './confirmed-act';
import type { ActConfirmCopy, OverCaptureCopy, ReceivedTwiceCopy } from './copy';
import { Notice } from './notice';

/**
 * The two decisions about money the terminal took that does not fit the sale,
 * each act confirmed by a reason and the person's PIN and sent at once:
 *
 * - {@link ReceivedTwiceBand} (State 4): the terminal approved a leg already
 *   received another way. The buyer paid twice; the operator gives one back.
 *   The band stays until one is chosen.
 * - {@link OverCaptureChoice} (State 5): the captures passed the total (an
 *   edit lowered it, which is never refused). Change in cash (primary), store
 *   credit (only with a buyer), or refund and charge again (a text button).
 *
 * The host sends each act through its own permission and PIN gate.
 *
 * The warning is the theme's warning notice (amber, never red: nothing
 * failed), and the choices sit under it on the paper, where every rank of
 * button reads at the theme's own contrast — never on the warning's fill.
 */

/** The question in a warning, and its answers on the paper below it. */
function Band({ dataTestId, children }: { dataTestId: string; children: ReactNode }): JSX.Element {
  return (
    <Box direction="column" gap={1.5} p={2} bg="paper" radius="md" bordered borderColor="warning" dataTestId={dataTestId}>
      {children}
    </Box>
  );
}

/**
 * The act chosen in a band, and where focus goes: the confirm step takes it
 * (its reason field), and "back" returns it to the button that was chosen, so
 * a keyboard never starts again from the top of the page.
 */
function useChoice<A extends string>() {
  const [chosen, setChosen] = useState<A | null>(null);
  const returnTo = useRef<A | null>(null);
  const back = (): void => {
    returnTo.current = chosen;
    setChosen(null);
  };
  /** The button that chooses `act`: it takes the focus when it comes back after "back". */
  const buttonOf = (act: A) => (button: { focus(): void } | null): void => {
    if (button === null || returnTo.current !== act) return;
    returnTo.current = null;
    button.focus();
  };
  return { chosen, choose: setChosen, back, buttonOf };
}

export type ReceivedTwiceAct = 'give-back' | 'refund-card';

export interface ReceivedTwiceBandProps {
  /** The capture's amount, formatted by the host. */
  readonly money: string;
  readonly copy: ReceivedTwiceCopy;
  readonly confirmCopy: ActConfirmCopy;
  readonly onAct: (act: ReceivedTwiceAct, input: { reason: string; pin: string }) => Promise<ConfirmedActAnswer>;
  /** The act was done: the band may go. */
  readonly onDone: (act: ReceivedTwiceAct) => void;
  readonly dataTestId?: string;
}

export function ReceivedTwiceBand({ money, copy, confirmCopy, onAct, onDone, dataTestId = 'terminal-received-twice' }: ReceivedTwiceBandProps): JSX.Element {
  const { chosen, choose, back, buttonOf } = useChoice<ReceivedTwiceAct>();
  const titleOf = (act: ReceivedTwiceAct): string => (act === 'give-back' ? copy.giveBack(money) : copy.refundCard);
  return (
    <Band dataTestId={dataTestId}>
      {chosen === null ? (
        <>
          <Notice variant="warning" title={copy.title(money)}>{copy.lede}</Notice>
          <ChoiceRow label={copy.title(money)}>
            <ActionButton rank="primary" buttonRef={buttonOf('give-back')} onClick={() => choose('give-back')} dataTestId={`${dataTestId}-give-back`}>
              {copy.giveBack(money)}
            </ActionButton>
            <ActionButton rank="secondary" buttonRef={buttonOf('refund-card')} onClick={() => choose('refund-card')} dataTestId={`${dataTestId}-refund-card`}>
              {copy.refundCard}
            </ActionButton>
          </ChoiceRow>
        </>
      ) : (
        <ActConfirm
          title={titleOf(chosen)}
          copy={confirmCopy}
          onSend={(input) => onAct(chosen, input)}
          onDone={() => onDone(chosen)}
          onBack={back}
          dataTestId={`${dataTestId}-confirm`}
        />
      )}
    </Band>
  );
}

export type OverCaptureAct = 'change' | 'credit' | 'refund-and-charge';

export interface OverCaptureChoiceProps {
  /** The excess, the capture to refund and the total to charge again, each formatted by the host. */
  readonly excess: string;
  readonly refund: string;
  readonly charge: string;
  /** The buyer's name. Store credit is offered only for an identified buyer. */
  readonly buyer: string | null;
  readonly copy: OverCaptureCopy;
  readonly confirmCopy: ActConfirmCopy;
  readonly onAct: (act: OverCaptureAct, input: { reason: string; pin: string }) => Promise<ConfirmedActAnswer>;
  readonly onDone: (act: OverCaptureAct) => void;
  readonly dataTestId?: string;
}

export function OverCaptureChoice(props: OverCaptureChoiceProps): JSX.Element {
  const { excess, refund, charge, buyer, copy, confirmCopy, onAct, onDone, dataTestId = 'terminal-over-capture' } = props;
  const { chosen, choose, back, buttonOf } = useChoice<OverCaptureAct>();
  const labels: Record<OverCaptureAct, string> = {
    change: copy.change(excess),
    credit: buyer === null ? '' : copy.credit(excess, buyer),
    'refund-and-charge': copy.refundAndCharge(refund, charge),
  };
  if (chosen !== null) {
    return (
      <Band dataTestId={dataTestId}>
        <ActConfirm
          title={labels[chosen]}
          copy={confirmCopy}
          onSend={(input) => onAct(chosen, input)}
          onDone={() => onDone(chosen)}
          onBack={back}
          dataTestId={`${dataTestId}-confirm`}
        />
      </Band>
    );
  }
  return (
    <Band dataTestId={dataTestId}>
      <Notice variant="warning" title={copy.title(excess)}>{copy.lede}</Notice>
      <ChoiceRow label={copy.title(excess)}>
        <ActionButton rank="primary" buttonRef={buttonOf('change')} onClick={() => choose('change')} dataTestId={`${dataTestId}-change`}>
          {labels.change}
        </ActionButton>
        {buyer === null ? null : (
          <ActionButton rank="secondary" buttonRef={buttonOf('credit')} onClick={() => choose('credit')} dataTestId={`${dataTestId}-credit`}>
            {labels.credit}
          </ActionButton>
        )}
        <ActionButton rank="tertiary" buttonRef={buttonOf('refund-and-charge')} onClick={() => choose('refund-and-charge')} dataTestId={`${dataTestId}-refund-and-charge`}>
          {labels['refund-and-charge']}
        </ActionButton>
      </ChoiceRow>
    </Band>
  );
}
