/**
 * A live (ACTIVE) row's re-verify (FUT-6499): the verify control beside
 * remove, the answer it gets in the row, and how the row tells the TXT record
 * was found again.
 */
import { useEffect, useRef, type JSX, type RefObject } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Chip } from '@12-apps/ui/data-display/Chip';
import { Button } from '@12-apps/ui/form/Button';
import { Icon } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';

import { ButtonFit } from '../../lifecycle/react/button-fit';
import { useFocusPlace, type FocusPlace } from '../../lifecycle/react/focus-place';
import { useDomainsScreen, type TenantDomainItem } from './context';
import { txtCopyOf, type TenantDomainActiveCopy, type TenantDomainTxtCopy } from './copy';
import { isTakenDown, type TxtAnswer } from './txt';
import type { FocusBack, useReVerifyFound } from './verify-answer';

/** This row's own refused write: where it is told, and how it closes. */
export interface RowRefusalState {
  /** What was refused: the principal is told under its control, anything else above the buttons. */
  kind: 'principal' | 'other';
  message: string;
  testId: string;
  onDismiss: () => void;
  /** A refused verify the host could name (FUT-6499): a live row answers it in its own words, one taken down in others. */
  reason?: 'plan' | 'rate';
  /** The refusal is the verify's own: it ends the re-verify ask (FUT-9556). */
  verify?: boolean;
}

/** The verify button itself: busy on a live row says so in its words; a pending one is held while any write runs. */
function VerifyButton({
  reVerify,
  busy,
  held,
  label,
  place,
  told,
  onVerify,
}: {
  reVerify: boolean;
  busy: boolean;
  /** It takes no press now, and no focus. */
  held: boolean;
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
        disabled={held}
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
 * the button's place, and back to the button once an answer went away with the
 * focus (`focusBack`): closed by the person, or ended by itself while the focus
 * was on its close (FUT-9769), which then moves with no scroll. A button that
 * can take no focus, held or not drawn, leaves it to the row's own box, whose
 * next Tab is the row's first live control. With the focus anywhere else,
 * nothing moves.
 * (The rate warning itself takes the focus while it is shown: `RateAnswer`.)
 */
function useAnswerFocus(answer: RowAnswer, held: boolean, focusBack: RefObject<FocusBack>, row: FocusPlace) {
  const button = useFocusPlace();
  const chip = useFocusPlace();
  useEffect(() => {
    const back = focusBack.current;
    focusBack.current = null;
    if (answer === 'plan') chip.node()?.focus();
    if (answer !== null || back === null) return;
    const place = (held ? null : button.node()) ?? row.node();
    place?.focus(back === 'ended' ? { preventScroll: true } : undefined);
  }, [answer, held, focusBack, row, button, chip]);
  return { button, chip };
}

/** A button that takes no press can keep no focus either; a live row's own verify holds nothing, it only says it is busy. */
const isHeld = (disabled: boolean, writing: boolean, answer: RowAnswer) => disabled || writing || answer === 'rate';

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
  row,
  told = null,
  onShowPlans,
  onVerify,
}: {
  pending: boolean;
  busy: boolean;
  disabled: boolean;
  /** The live row's answer to its re-verify; `rate` holds the button until it is closed. */
  answer: RowAnswer;
  /** Set when an answer went away with the focus: the button takes it back. */
  focusBack: RefObject<FocusBack>;
  /** The row's own box: takes that focus while the button can not. */
  row: FocusPlace;
  /** What the host said the verify saw, once in: the button is kept in view under its answer. */
  told?: TxtAnswer['kind'] | null;
  onShowPlans?: () => void;
  onVerify: () => void;
}): JSX.Element | null {
  const { copy } = useDomainsScreen();
  const live = copy.active;
  const reVerify = !pending && live !== undefined;
  const held = isHeld(disabled, busy && !reVerify, answer);
  const { button, chip } = useAnswerFocus(answer, held, focusBack, row);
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
      held={held}
      label={label}
      place={button}
      told={told}
      onVerify={onVerify}
    />
  );
}

/**
 * An answer's close: the alert's own X is 28px, this one a 40px target. Taken
 * away while the focus is on it, it says so in `focusBack`: the answer ended by
 * itself, and the focus would be lost with it.
 */
function CloseAction({
  label,
  onClose,
  focusBack,
  testId,
}: {
  label: string;
  onClose: () => void;
  focusBack: RefObject<FocusBack>;
  testId: string;
}): JSX.Element {
  const focused = useRef(false);
  useEffect(
    () => () => {
      if (focused.current) focusBack.current ??= 'ended';
    },
    [focusBack],
  );
  return (
    <Button
      variant="text"
      size="sm"
      tapSize="px(40)"
      icon={<Icon name="Close" size="xs" />}
      aria-label={label}
      onClick={onClose}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
      }}
      dataTestId={testId}
    />
  );
}

/**
 * Too many tries: the warning takes the keyboard focus, since the button it
 * holds can keep none, and its close is a 40px target.
 */
function RateAnswer({
  refusal,
  words,
  onClose,
  focusBack,
}: {
  refusal: RowRefusalState;
  words: string;
  onClose: () => void;
  focusBack: RefObject<FocusBack>;
}): JSX.Element {
  const { copy } = useDomainsScreen();
  const place = useFocusPlace();
  useEffect(() => place.node()?.focus(), [place]);
  return (
    <Alert
      ref={place.attach}
      variant="warning"
      description={words}
      action={<CloseAction label={copy.closeAlert} onClose={onClose} focusBack={focusBack} testId={`${refusal.testId}-close`} />}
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
  focusBack,
}: {
  answer: Exclude<TxtAnswer, { kind: 'found' }>;
  words: TenantDomainTxtCopy;
  platformAddress?: string;
  onClose: () => void;
  focusBack: RefObject<FocusBack>;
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
      action={<CloseAction label={copy.closeAlert} onClose={onClose} focusBack={focusBack} testId="domain-verify-txt-close" />}
      data-testid="domain-verify-txt"
      data-answer={answer.kind}
    />
  );
}

/**
 * A refused verify's words. The live row's may say the domain stays live, so a
 * domain taken down has its own (FUT-9769), and without them is told the
 * host's refusal as it came.
 */
function refusalWords(refusal: RowRefusalState, domain: TenantDomainItem, live: TenantDomainActiveCopy): string {
  const rate = refusal.reason === 'rate';
  if (!isTakenDown(domain)) return rate ? live.verifyRate : live.planNote;
  return (rate ? live.takenDownVerifyRate : live.takenDownPlanNote) ?? refusal.message;
}

/**
 * The answer of a live row's re-verify, in the row: found (the TXT record was
 * seen again, so the last verify time moved), not found (the verify settled,
 * refused nothing, and left the time as it was), too many tries, or not in the
 * plan. Each closes; a refused one closes its refusal. A close by the person
 * hands the focus back to Verificar first (`handBack`).
 */
export function ReVerifyAnswer({
  domain,
  reVerify,
  refusal,
  platformAddress,
}: {
  domain: TenantDomainItem;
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
        words={refusalWords(refusal, domain, live)}
        focusBack={reVerify.focusBack}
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
        {refusalWords(refusal, domain, live)}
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
  const { told, found, notFound, focusBack } = reVerify;
  const words = txtCopyOf(live);
  // The host's answer wins over the row's guess: what it said it saw is the one warning (FUT-9526).
  if (told !== null && told.kind !== 'found' && words !== null) {
    return <TxtAnswerAlert answer={told} words={words} platformAddress={platformAddress} onClose={onClose} focusBack={focusBack} />;
  }
  if (found) {
    return (
      <Alert
        variant="success"
        description={live.verifyFound}
        action={<CloseAction label={copy.closeAlert} onClose={onClose} focusBack={focusBack} testId="domain-verify-found-close" />}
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
      action={<CloseAction label={copy.closeAlert} onClose={onClose} focusBack={focusBack} testId="domain-verify-notfound-close" />}
      data-testid="domain-verify-notfound"
    />
  );
}

/** What `useReVerifyFound` gives the row. */
type ReVerifyState = ReturnType<typeof useReVerifyFound>;
