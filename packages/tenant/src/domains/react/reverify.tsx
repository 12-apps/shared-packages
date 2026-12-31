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
import type { TxtPresence } from '../port';
import { useDomainsScreen, type TenantDomainItem } from './context';
import { txtCopyOf, type TenantDomainActiveCopy, type TenantDomainTxtCopy } from './copy';
import { txtAnswerOf, txtAtTap, type TxtAnswer } from './txt';
import { answerOf, useTxtMissing, type Asked } from './verify-answer';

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
  told,
  onVerify,
}: {
  reVerify: boolean;
  busy: boolean;
  disabled: boolean;
  rate: boolean;
  label: string;
  place: FocusPlace;
  /** What the host said the verify saw: each new answer keeps the button in view as the re-read redraws the row (FUT-9526 UI-1). */
  told: TxtAnswer['kind'] | null;
  onVerify: () => void;
}): JSX.Element {
  return (
    <ButtonFit revealKey={told ?? undefined}>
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

/** A live row's answer to its re-verify: found (or what the host said it saw), not found, too many tries, or not in the plan. */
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
  told = null,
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
  /** What the host said the verify saw, once in: the button is kept in view under its answer. */
  told?: TxtAnswer['kind'] | null;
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
      told={told}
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

const TXT_ANSWER_VARIANT = {
  firstMiss: 'warning',
  stillMissing: 'warning',
  stillDown: 'danger',
  unknown: 'info',
} as const;

/**
 * A re-verify that did not find the TXT record (FUT-9526), or could not ask:
 * the count starts now, the date stays the same, the domain stays down and
 * where the tenant still answers, or try again. Told politely: the focus stays
 * on Verificar.
 */
function TxtAnswerAlert({
  answer,
  words,
  platformAddress,
  onClose,
}: {
  answer: Exclude<TxtAnswer, { kind: 'found' }>;
  words: TenantDomainTxtCopy;
  platformAddress?: string;
  onClose: () => void;
}): JSX.Element {
  const { copy } = useDomainsScreen();
  const description =
    answer.kind === 'firstMiss'
      ? words.verifyFirstMiss
      : answer.kind === 'stillMissing'
        ? words.verifyStillMissing(answer.until)
        : answer.kind === 'stillDown'
          ? words.verifyStillDown(platformAddress ?? null)
          : words.verifyUnknown;
  return (
    <Alert
      variant={TXT_ANSWER_VARIANT[answer.kind]}
      announce="polite"
      description={description}
      action={<CloseAction label={copy.closeAlert} onClose={onClose} testId="domain-verify-txt-close" />}
      data-testid="domain-verify-txt"
      data-answer={answer.kind}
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
  platformAddress,
}: {
  reVerify: ReVerifyState;
  refusal: RowRefusalState | null;
  /** The tenant's platform address: where a domain taken down still answers. */
  platformAddress?: string;
}): JSX.Element | null {
  const { copy } = useDomainsScreen();
  const { close: onCloseAnswer, handBack: onClosed } = reVerify;
  const live = copy.active;
  if (live === undefined) return null;
  const close = () => {
    onClosed();
    onCloseAnswer();
  };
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
  return <VerifyResult reVerify={reVerify} live={live} platformAddress={platformAddress} onClose={close} />;
}

/** What a settled verify saw: the host's answer when it told one, else found, or not found when the pack has the words. */
function VerifyResult({
  reVerify,
  live,
  platformAddress,
  onClose,
}: {
  reVerify: ReVerifyState;
  live: TenantDomainActiveCopy;
  platformAddress?: string;
  onClose: () => void;
}): JSX.Element | null {
  const { copy } = useDomainsScreen();
  const { told, found, notFound } = reVerify;
  const words = txtCopyOf(live);
  // The host's answer wins over the row's guess: what it said it saw is the one warning (FUT-9526).
  if (told !== null && told.kind !== 'found' && words !== null) {
    return <TxtAnswerAlert answer={told} words={words} platformAddress={platformAddress} onClose={onClose} />;
  }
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

/** What the host's `settled` hands back once the verify's re-read is in: what it saw of the TXT record, or null for nothing to tell. */
export type TenantDomainVerifyAnswer = { txt: TxtPresence } | null;

/**
 * Did the re-verify this row asked for find the TXT record? A host that says
 * what the verify saw (`settled`, FUT-9526) is answered with it, read against
 * the row as it was at the tap: the host's answer wins over the row's guess,
 * and null tells nothing of the row's own. Without it: only a successful
 * verify writes `verifiedAt`, so a time newer than the one at the tap says so;
 * a verify that did not see it leaves the time as it was. That is a not-found
 * answer (FUT-9556) once the write went busy after the tap and settled with no
 * refusal of the verify itself (`refused`): a tap that never ran, or one the
 * host refused, claims nothing, also once its refusal is closed (the refusal
 * ends the ask). Another write of the row being refused leaves the answer as it
 * is.
 *
 * `missing` outlives the answer's close: the TXT check stays a warning while
 * `verifiedAt` is still the time that verify left, until a later one moves it.
 */
export function useReVerifyFound(domain: TenantDomainItem, busy: boolean, refused: boolean) {
  const [asked, setAsked] = useState<Asked | null>(null);
  /** What the host said the verify saw: undefined until it says, null for nothing to tell. */
  const [said, setSaid] = useState<TxtAnswer | null | undefined>(undefined);
  const focusBack = useRef(false);
  /** Each ask's turn: a `settled` from an earlier tap is not this one's answer. */
  const turn = useRef(0);
  if (asked !== null && busy && !asked.ran) setAsked({ ...asked, ran: true });
  // A refusal for the verify that ran ends the ask: it claims nothing, found or
  // not, once the refusal is closed either.
  if (asked?.ran === true && !busy && refused) setAsked(null);
  const { told, found, notFound } = answerOf(asked, said, { verifiedAt: domain.verifiedAt, busy, refused });
  const missing = useTxtMissing(asked, { found, notFound }, domain.verifiedAt);
  return {
    found,
    notFound,
    missing,
    /** The host's answer, once in and the row no longer busy. */
    told,
    /** Asks again; what it returns is the write's `settled`, which reads the answer against the row now. */
    ask: () => {
      const tap = txtAtTap(domain);
      const mine = ++turn.current;
      setAsked({ at: domain.verifiedAt, ran: false });
      setSaid(undefined);
      return (answer: TenantDomainVerifyAnswer) => {
        if (mine === turn.current) setSaid(answer === null ? null : txtAnswerOf(answer.txt, tap));
      };
    },
    close: () => {
      setAsked(null);
      setSaid(undefined);
    },
    /** Set by a close the person made; Verificar takes the focus back. */
    focusBack,
    handBack: () => {
      focusBack.current = true;
    },
  };
}

/** What `useReVerifyFound` gives the row. */
type ReVerifyState = ReturnType<typeof useReVerifyFound>;
