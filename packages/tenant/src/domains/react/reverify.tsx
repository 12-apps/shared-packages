/**
 * A live (ACTIVE) row's re-verify (FUT-6499): the verify control beside
 * remove, the answer it gets in the row, and how the row tells the TXT record
 * was found again.
 */
import { useEffect, useRef, useState, type JSX, type RefObject } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Chip } from '@12-apps/ui/data-display/Chip';
import { Button } from '@12-apps/ui/form/Button';
import { Icon } from '@12-apps/ui/icons';
import { Text } from '@12-apps/ui/typography/Text';

import { useDomainsScreen, type TenantDomainItem } from './context';

/** This row's own refused write: where it is told, and how it closes. */
export interface RowRefusalState {
  /** What was refused: the principal is told under its control, anything else above the buttons. */
  kind: 'principal' | 'other';
  message: string;
  testId: string;
  onDismiss: () => void;
  /** A refused verify the host could name (FUT-6499): a live row answers it in its own words. */
  reason?: 'plan' | 'rate';
}

/** The verify button itself: busy on a live row says so in its words; a pending one is held while any write runs. */
function VerifyButton({
  reVerify,
  busy,
  disabled,
  rate,
  label,
  buttonRef,
  onVerify,
}: {
  reVerify: boolean;
  busy: boolean;
  disabled: boolean;
  rate: boolean;
  label: string;
  buttonRef: RefObject<HTMLButtonElement | null>;
  onVerify: () => void;
}): JSX.Element {
  return (
    <Button
      ref={buttonRef}
      variant="solid"
      color="primary"
      size="sm"
      disabled={disabled || (busy && !reVerify) || rate}
      loading={reVerify && busy}
      onClick={onVerify}
      dataTestId="domain-verify"
    >
      {label}
    </Button>
  );
}

/** A live row's answer to its re-verify: found, too many tries, or not in the plan. */
export type RowAnswer = 'found' | 'plan' | 'rate' | null;

/**
 * Where the keyboard goes after a live row's answer: to the plan chip that took
 * the button's place, and back to the button once the rate warning or the
 * found answer is closed.
 * (The warning itself takes the focus while it is shown: `RateAnswer`.)
 */
function useAnswerFocus(answer: RowAnswer) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const chipRef = useRef<HTMLDivElement>(null);
  const before = useRef(answer);
  useEffect(() => {
    if (answer === 'plan') chipRef.current?.focus();
    if (answer === null && (before.current === 'rate' || before.current === 'found')) buttonRef.current?.focus();
    before.current = answer;
  }, [answer]);
  return { buttonRef, chipRef };
}

/**
 * Verify, first of the row's buttons. An ACTIVE domain is verified again from
 * here too, when the host's pack has the live row's words; a tenant whose plan
 * leaves it out sees that in the button's place.
 */
export function VerifyControl({
  pending,
  busy,
  disabled,
  answer,
  onShowPlans,
  onVerify,
}: {
  pending: boolean;
  busy: boolean;
  disabled: boolean;
  /** The live row's answer to its re-verify; `rate` holds the button until it is closed. */
  answer: RowAnswer;
  onShowPlans?: () => void;
  onVerify: () => void;
}): JSX.Element | null {
  const { copy } = useDomainsScreen();
  const { buttonRef, chipRef } = useAnswerFocus(answer);
  const live = copy.active;
  const reVerify = !pending && live !== undefined;
  if (reVerify && answer === 'plan') {
    return (
      <Chip
        ref={chipRef}
        tapFloor
        label={live.planLocked}
        icon={<Icon name="LockOutlined" size="xs" />}
        variant="outlined"
        onClick={onShowPlans}
        dataTestId="domain-verify-plan"
      />
    );
  }
  if (!pending && !reVerify) return null;
  const label = reVerify && busy ? live.verifying : copy.records.verifyAction;
  return (
    <VerifyButton
      reVerify={reVerify}
      busy={busy}
      disabled={disabled}
      rate={answer === 'rate'}
      label={label}
      buttonRef={buttonRef}
      onVerify={onVerify}
    />
  );
}

/** An answer's close: the alert's own X is 28px, this one a 40px target. */
function CloseAction({ label, onClose, testId }: { label: string; onClose: () => void; testId: string }): JSX.Element {
  return (
    <Button
      variant="text"
      size="sm"
      tapSize="px(40)"
      icon={<Icon name="Close" size="xs" />}
      aria-label={label}
      onClick={onClose}
      dataTestId={testId}
    />
  );
}

/**
 * Too many tries: the warning takes the keyboard focus, since the button it
 * holds can keep none, and its close is a 40px target.
 */
function RateAnswer({ refusal }: { refusal: RowRefusalState }): JSX.Element | null {
  const { copy } = useDomainsScreen();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  if (copy.active === undefined) return null;
  return (
    <Alert
      ref={ref}
      variant="warning"
      description={copy.active.verifyRate}
      action={<CloseAction label={copy.closeAlert} onClose={refusal.onDismiss} testId={`${refusal.testId}-close`} />}
      data-testid={refusal.testId}
    />
  );
}

/**
 * The answer of a live row's re-verify, in the row: found (the TXT record was
 * seen again, so the last verify time moved), too many tries, or not in the
 * plan. Each closes; a refused one closes its refusal.
 */
export function ReVerifyAnswer({
  found,
  refusal,
  onCloseFound,
}: {
  found: boolean;
  refusal: RowRefusalState | null;
  onCloseFound: () => void;
}): JSX.Element | null {
  const { copy } = useDomainsScreen();
  const live = copy.active;
  if (live === undefined) return null;
  if (refusal?.reason === 'rate') return <RateAnswer refusal={refusal} />;
  if (refusal?.reason === 'plan') {
    return (
      <Text variant="caption" size="xs" wrapAnywhere role="status" data-testid={refusal.testId}>
        {live.planNote}
      </Text>
    );
  }
  if (!found) return null;
  return (
    <Alert
      variant="success"
      description={live.verifyFound}
      action={<CloseAction label={copy.closeAlert} onClose={onCloseFound} testId="domain-verify-found-close" />}
      data-testid="domain-verify-found"
    />
  );
}

/**
 * Did the re-verify this row asked for find the TXT record? Only a successful
 * verify writes `verifiedAt`, so a time newer than the one at the tap says so;
 * a verify that did not see it leaves the time as it was.
 */
export function useReVerifyFound(domain: TenantDomainItem, busy: boolean) {
  const [asked, setAsked] = useState<{ at: string | null } | null>(null);
  const found = asked !== null && !busy && domain.verifiedAt !== null && domain.verifiedAt !== asked.at;
  return {
    found,
    ask: () => setAsked({ at: domain.verifiedAt }),
    close: () => setAsked(null),
  };
}
