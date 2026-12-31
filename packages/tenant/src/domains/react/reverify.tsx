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
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';

import { ButtonFit } from '../../lifecycle/react/button-fit';
import { useFocusPlace, type FocusPlace } from '../../lifecycle/react/focus-place';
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
  /** The refusal is the verify's own: it ends the re-verify ask (FUT-9556). */
  verify?: boolean;
}

/** The verify button itself: busy on a live row says so in its words; a pending one is held while any write runs. */
function VerifyButton({
  reVerify,
  busy,
  disabled,
  rate,
  label,
  place,
  onVerify,
}: {
  reVerify: boolean;
  busy: boolean;
  disabled: boolean;
  rate: boolean;
  label: string;
  place: FocusPlace;
  onVerify: () => void;
}): JSX.Element {
  return (
    <ButtonFit>
      <Button
        ref={place.attach}
        variant="solid"
        color="primary"
        size="sm"
        wrapLabel
        disabled={disabled || (busy && !reVerify) || rate}
        loading={reVerify && busy}
        onClick={onVerify}
        dataTestId="domain-verify"
      >
        {label}
      </Button>
    </ButtonFit>
  );
}

/** A live row's answer to its re-verify: found, not found, too many tries, or not in the plan. */
export type RowAnswer = 'found' | 'notfound' | 'plan' | 'rate' | null;

/**
 * Where the keyboard goes after a live row's answer: to the plan chip that took
 * the button's place, and back to the button once the person closed the rate
 * warning, the found or the not-found answer (`focusBack`, set by the close). An answer that
 * goes away for any other reason, another write of the row running, leaves the
 * focus where it is.
 * (The warning itself takes the focus while it is shown: `RateAnswer`.)
 */
function useAnswerFocus(answer: RowAnswer, focusBack: RefObject<boolean>) {
  const button = useFocusPlace();
  const chip = useFocusPlace();
  useEffect(() => {
    if (answer === 'plan') chip.node()?.focus();
    if (answer === null && focusBack.current) {
      focusBack.current = false;
      button.node()?.focus();
    }
  }, [answer, focusBack, button, chip]);
  return { button, chip };
}

/**
 * Verify, first of the row's buttons. An ACTIVE domain is verified again from
 * here too, when the host's pack has the live row's words; a tenant whose plan
 * leaves it out sees that in the button's place, on a neutral chip: an
 * outlined primary one inks its label in the brand colour on that colour's own
 * tint, under AA by day and by night once focused (FUT-9536). It is dashed: a
 * capability the plan leaves out is not live, its label says so, and the dashed
 * border, in the secondary ink, stands 3:1 off the card where the plain grey
 * hairline does not.
 */
export function VerifyControl({
  pending,
  busy,
  disabled,
  answer,
  focusBack,
  onShowPlans,
  onVerify,
}: {
  pending: boolean;
  busy: boolean;
  disabled: boolean;
  /** The live row's answer to its re-verify; `rate` holds the button until it is closed. */
  answer: RowAnswer;
  /** Set when the person closed the answer: the button takes the focus back. */
  focusBack: RefObject<boolean>;
  onShowPlans?: () => void;
  onVerify: () => void;
}): JSX.Element | null {
  const { copy } = useDomainsScreen();
  const { button, chip } = useAnswerFocus(answer, focusBack);
  const live = copy.active;
  const reVerify = !pending && live !== undefined;
  if (reVerify && answer === 'plan') {
    return (
      <Box direction="row" align="start" shrink={1} minWidth={0}>
        <Chip
          ref={chip.attach}
          tapFloor
          wrapLabel
          label={live.planLocked}
          icon={<Icon name="LockOutlined" size="xs" />}
          variant="outlined"
          color="neutral"
          dashed
          onClick={onShowPlans}
          dataTestId="domain-verify-plan"
        />
      </Box>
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
      place={button}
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
function RateAnswer({ refusal, onClose }: { refusal: RowRefusalState; onClose: () => void }): JSX.Element | null {
  const { copy } = useDomainsScreen();
  const place = useFocusPlace();
  useEffect(() => place.node()?.focus(), [place]);
  if (copy.active === undefined) return null;
  return (
    <Alert
      ref={place.attach}
      variant="warning"
      description={copy.active.verifyRate}
      action={<CloseAction label={copy.closeAlert} onClose={onClose} testId={`${refusal.testId}-close`} />}
      data-testid={refusal.testId}
    />
  );
}

/**
 * The answer of a live row's re-verify, in the row: found (the TXT record was
 * seen again, so the last verify time moved), not found (the verify settled,
 * refused nothing, and left the time as it was), too many tries, or not in the
 * plan. Each closes; a refused one closes its refusal. A close by the person
 * hands the focus back to Verificar first (`handBack`).
 */
export function ReVerifyAnswer({
  reVerify,
  refusal,
}: {
  reVerify: ReVerifyState;
  refusal: RowRefusalState | null;
}): JSX.Element | null {
  const { copy } = useDomainsScreen();
  const { found, notFound, close: onCloseAnswer, handBack: onClosed } = reVerify;
  const live = copy.active;
  if (live === undefined) return null;
  if (refusal?.reason === 'rate') {
    const onDismiss = refusal.onDismiss;
    return (
      <RateAnswer
        refusal={refusal}
        onClose={() => {
          onClosed();
          onDismiss();
        }}
      />
    );
  }
  if (refusal?.reason === 'plan') {
    return (
      <Text variant="caption" size="xs" wrapAnywhere role="status" data-testid={refusal.testId}>
        {live.planNote}
      </Text>
    );
  }
  const onClose = () => {
    onClosed();
    onCloseAnswer();
  };
  if (found) {
    return (
      <Alert
        variant="success"
        description={live.verifyFound}
        action={<CloseAction label={copy.closeAlert} onClose={onClose} testId="domain-verify-found-close" />}
        data-testid="domain-verify-found"
      />
    );
  }
  // A pack without the words gives a not-found verify no answer, as before FUT-9556.
  if (!notFound || live.verifyNotFound === undefined) return null;
  return (
    <Alert
      variant="warning"
      role="status"
      description={live.verifyNotFound}
      action={<CloseAction label={copy.closeAlert} onClose={onClose} testId="domain-verify-notfound-close" />}
      data-testid="domain-verify-notfound"
    />
  );
}

/** A tap on Verificar: the last-seen time then, and whether its write has gone busy since. */
interface Asked {
  at: string | null;
  ran: boolean;
}

/** What a settled re-verify answered, from the time it left. */
function verifyAnswer(asked: Asked | null, verifiedAt: string | null, busy: boolean, refused: boolean) {
  if (asked === null || busy) return { found: false, notFound: false };
  const found = verifiedAt !== null && verifiedAt !== asked.at;
  return { found, notFound: asked.ran && !refused && verifiedAt === asked.at };
}

/** The time a not-found verify left; the TXT is missing while `verifiedAt` still reads it. */
function useTxtMissing(asked: Asked | null, notFound: boolean, verifiedAt: string | null): boolean {
  const [missedAt, setMissedAt] = useState<{ at: string | null } | null>(null);
  if (notFound && asked !== null && missedAt?.at !== asked.at) setMissedAt({ at: asked.at });
  return missedAt !== null && verifiedAt === missedAt.at;
}

/**
 * Did the re-verify this row asked for find the TXT record? Only a successful
 * verify writes `verifiedAt`, so a time newer than the one at the tap says so;
 * a verify that did not see it leaves the time as it was. That is a not-found
 * answer (FUT-9556) once the write went busy after the tap and settled with no
 * refusal of the verify itself (`refused`): a tap that never ran, or one the
 * host refused, claims nothing, also once its refusal is closed (the refusal
 * ends the ask). Another write of the row being refused leaves the answer as it
 * is. The host's `run()` returns nothing, so the busy cycle is the signal.
 *
 * `missing` outlives the answer's close: the TXT check stays a warning while
 * `verifiedAt` is still the time that verify left, until a later one moves it.
 */
export function useReVerifyFound(domain: TenantDomainItem, busy: boolean, refused: boolean) {
  const [asked, setAsked] = useState<Asked | null>(null);
  const focusBack = useRef(false);
  if (asked !== null && busy && !asked.ran) setAsked({ ...asked, ran: true });
  // A refusal for the verify that ran ends the ask: it claims nothing, found or
  // not, once the refusal is closed either.
  if (asked?.ran === true && !busy && refused) setAsked(null);
  const { found, notFound } = verifyAnswer(asked, domain.verifiedAt, busy, refused);
  const missing = useTxtMissing(asked, notFound, domain.verifiedAt);
  return {
    found,
    notFound,
    missing,
    ask: () => setAsked({ at: domain.verifiedAt, ran: false }),
    close: () => setAsked(null),
    /** Set by a close the person made; Verificar takes the focus back. */
    focusBack,
    handBack: () => {
      focusBack.current = true;
    },
  };
}

/** What `useReVerifyFound` gives the row. */
type ReVerifyState = ReturnType<typeof useReVerifyFound>;
