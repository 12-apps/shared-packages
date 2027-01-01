/**
 * One claimed domain: its name and status, a pair's principal address
 * (pending or active; no choice once its `www.` goes through an edge AND points here), the records to publish, the pointing warning, where an
 * active one answers, and the verify / remove buttons.
 */
import type { JSX } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Chip } from '@12-apps/ui/data-display/Chip';
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import { useFocusPlace, type FocusPlace } from '../../lifecycle/react/focus-place';
import { ActiveChecks } from './checks';
import { usePhoneCopy, useDomainsScreen, type TenantDomainItem } from './context';
import { EdgePrincipalLine } from './edge';
import { RowPrincipal } from './principal';
import { RowFrame } from './row-frame';
import { titled } from './platform';
import {
  PairPointingRecord,
  PointingRecord,
  PointingWarning,
  VerificationRecord,
  domainName,
  removalConsequence,
  statusLabelFor,
} from './records';
import {
  ReVerifyAnswer,
  VerifyControl,
  type RowAnswer,
  type RowRefusalState,
} from './reverify';
import { useReVerifyFound, type TenantDomainVerifyAnswer } from './verify-answer';
import { isTakenDown, txtStateOf } from './txt';
import { txtCopyOf, type TenantDomainsCopy } from './copy';

export type { RowRefusalState } from './reverify';

/**
 * One domain's refused write, told INSIDE that domain's row, by the control
 * that was tapped: at the head of the card it sat a phone's height above the
 * tap, and the tap looked like it did nothing. It comes into view as it
 * appears (nearest, with room for the control under it). No title: the row's
 * own heading already names the domain.
 */
export function RowRefusal({
  message,
  testId,
  onDismiss,
}: {
  message: string;
  testId: string;
  onDismiss: () => void;
}): JSX.Element {
  const { copy } = useDomainsScreen();
  return (
    <Box alignSelf="stretch" scrollMarginBottom={7} revealKey={message}>
      <Alert
        variant="danger"
        description={message}
        closable
        closeLabel={copy.closeAlert}
        onClose={onDismiss}
        data-testid={testId}
      />
    </Box>
  );
}

/**
 * The row's action buttons: verify and the confirm-gated remove, from the
 * left, the primary solid and the secondary its inverse. An ACTIVE domain is
 * verified again from here too (FUT-6499), when the host's pack has the live
 * row's words: while it runs the button says so; a tenant whose plan leaves it
 * out sees that in the button's place.
 */
function DomainActions({
  domain,
  pending,
  live,
  busy,
  disabled,
  answer,
  reVerify,
  row,
  onShowPlans,
  onVerify,
  onRemove,
}: {
  domain: TenantDomainItem;
  pending: boolean;
  /** Drawn as a live row (ACTIVE, or taken down for its TXT record): verified again with the live row's answers. */
  live: boolean;
  busy: boolean;
  disabled: boolean;
  /** The live row's answer to its re-verify; `rate` holds the button until it is closed. */
  answer: RowAnswer;
  /** The row's re-verify: the focus it hands back, and what the host said it saw. */
  reVerify: Pick<ReturnType<typeof useReVerifyFound>, 'focusBack' | 'told'>;
  /** The row's own box: takes the focus while Verificar can not. */
  row: FocusPlace;
  onShowPlans?: () => void;
  onVerify: () => void;
  onRemove: () => Promise<void>;
}): JSX.Element {
  const { copy, components } = useDomainsScreen();
  const { ConfirmButton } = components;
  return (
    <Box direction="row" gap={1}>
      <VerifyControl
        pending={pending && !live}
        busy={busy}
        disabled={disabled}
        answer={answer}
        focusBack={reVerify.focusBack}
        row={row}
        told={reVerify.told?.kind ?? null}
        onShowPlans={onShowPlans}
        onVerify={onVerify}
      />
      {/* Confirm-gated: it archives the domain and frees its name, which the popup says. */}
      <ConfirmButton
        variant="outline"
        color="primary"
        size="sm"
        disabled={busy}
        onClick={onRemove}
        confirm={{
          title: copy.records.removeTitle,
          entityName: domainName(domain, copy.pair),
          description: removalConsequence(pending, copy.pair),
          confirmText: copy.records.removeAction,
        }}
        dataTestId="domain-remove"
      >
        {copy.records.removeAction}
      </ConfirmButton>
    </Box>
  );
}

/**
 * An active domain's one line: where the tenant answers and what is sent
 * there (the pair's other name, and the platform's address when this is the
 * main domain). Silent while the DNS is known to point elsewhere: the warning
 * says what is true then.
 */
function AnswersLine({ domain }: { domain: TenantDomainItem }): JSX.Element | null {
  const { copy } = useDomainsScreen();
  const pair = copy.pair;
  const phone = usePhoneCopy();
  if (domain.status !== 'ACTIVE' || domain.dnsPointsHere === false) return null;
  const other = domain.wwwHostname === null ? null : domain.principal === 'root' ? domain.wwwHostname : domain.hostname;
  const answers = pair.answersAt(domain.principalHostname);
  const redirects = pair.redirectsFrom(other, domain.canonical);
  const strong = (text: string) => (
    <Text as="span" variant="body" size="sm" weight="semibold">
      {text}
    </Text>
  );
  return (
    <Text variant="body" size="sm" data-testid="domain-answers" wrapAnywhere>
      {answers.before}
      {strong(domain.principalHostname)}
      {answers.after}
      {redirects.before}
      {other === null ? null : phone ? pair.otherNamePhone(domain.principal) : strong(other)}
      {redirects.after}
    </Text>
  );
}

/**
 * The status pill: amber while it waits or does not answer here yet, green
 * once it serves. `soft` holds its words at 4.5:1 on its own ground, by day
 * and by night. A long label takes a second line rather than lose its end; its
 * title carries the words whole too.
 */
function StatusChip({ domain }: { domain: TenantDomainItem }): JSX.Element {
  const { copy } = useDomainsScreen();
  const words = txtCopyOf(copy.active);
  const txt = words === null ? ({ kind: 'seen' } as const) : txtStateOf(domain);
  const serving = domain.status === 'ACTIVE' && domain.dnsPointsHere !== false && txt.kind === 'seen';
  // The TXT record gone says when the domain goes down, amber; taken down for it, red (FUT-9526).
  const label =
    words === null || txt.kind === 'seen'
      ? statusLabelFor(domain, copy.records)
      : txt.kind === 'down'
        ? words.takenDownChip
        : words.txtMissingChip(txt.until);
  const color = txt.kind === 'down' ? 'danger' : serving ? 'success' : 'warning';
  return (
    <Box component="span" direction="row" maxWidth="100%" {...titled(label)}>
      <Chip wrapLabel label={label} size="sm" variant="soft" color={color} dataTestId="domain-status" />
    </Box>
  );
}

/** The records a row still needs published, and the pointing warning. */
function RowRecords({ domain, dnsTargets }: { domain: TenantDomainItem; dnsTargets: string[] }): JSX.Element {
  const { copy } = useDomainsScreen();
  const pending = domain.status !== 'ACTIVE';
  return (
    <>
      {pending ? <VerificationRecord domain={domain} /> : null}
      {/* The pointing record stays on screen while the name still resolves
          elsewhere: an ACTIVE domain that is not pointed here is exactly the
          one whose owner needs it, and the warning below sends them to it. */}
      {pending || domain.dnsPointsHere === false ? (
        domain.wwwHostname !== null ? (
          <PairPointingRecord domain={domain} dnsTargets={dnsTargets} numbered={pending} />
        ) : (
          <PointingRecord
            dnsTargets={dnsTargets}
            hostname={domain.hostname}
            records={domain.dnsRecords.pointing}
            numbered={pending}
            copy={copy.records}
          />
        )
      ) : null}
      <PointingWarning domain={domain} copy={copy.records} />
    </>
  );
}

/** The row's heading: the domain's name and its status. */
function RowHeading({ domain }: { domain: TenantDomainItem }): JSX.Element {
  const { copy } = useDomainsScreen();
  return (
    <Box direction="row" align="baseline" gap={1.5} wrap>
      <Text variant="body" size="sm" weight="semibold" as="span" wrapAnywhere>
        {domainName(domain, copy.pair)}
      </Text>
      <StatusChip domain={domain} />
    </Box>
  );
}

/** What one domain's row is handed. */
interface DomainRowProps {
  domain: TenantDomainItem;
  dnsTargets: string[];
  disabled: boolean;
  /** THIS domain's write is in flight, never another domain's. */
  busy: boolean;
  refusal?: RowRefusalState | null;
  /** Just restored: scroll it into view and focus it. */
  reveal?: boolean;
  onRevealed?: () => void;
  /** The tenant's platform address, under the live row's third check. */
  platformAddress?: string;
  /** Opens the plans, from a live row whose plan leaves its verify out. */
  onShowPlans?: () => void;
  /** Runs the verify; `settled` is how the host says what it saw (FUT-9526). */
  onVerify: (settled: (answer: TenantDomainVerifyAnswer) => void) => void;
  onPrincipal: (principal: 'root' | 'www') => void;
  onRemove: () => Promise<void>;
}

/**
 * Where the row tells its refusal: a live row answers one it can name in its
 * own words (`answered`); anything else is told by the control that was tapped.
 */
function useRowRefusal(refusal: RowRefusalState | null, live: boolean) {
  const answered = live && refusal?.kind === 'other' && refusal.reason !== undefined ? refusal : null;
  const told = (kind: RowRefusalState['kind']) =>
    refusal !== null && refusal.kind === kind && refusal !== answered ? (
      <RowRefusal message={refusal.message} testId={refusal.testId} onDismiss={refusal.onDismiss} />
    ) : null;
  return { answered, told };
}

/** The words that draw the row live: an ACTIVE domain, or one taken down for its TXT record when the pack has the words (FUT-9526). */
function liveCopyOf(domain: TenantDomainItem, copy: TenantDomainsCopy): TenantDomainsCopy['active'] | undefined {
  const pending = domain.status !== 'ACTIVE';
  return !pending || (isTakenDown(domain) && txtCopyOf(copy.active) !== null) ? copy.active : undefined;
}

const isVerifyRefusal = (r: RowRefusalState | null): boolean => r?.verify === true;

/** What the buttons answer: the row's refusal, else what the verify found, did not find, or told it saw. */
function actionsAnswer(answered: RowRefusalState | null, reVerify: ReturnType<typeof useReVerifyFound>): RowAnswer {
  if (answered?.reason !== undefined) return answered.reason;
  if (reVerify.found) return 'found';
  if (reVerify.notFound) return 'notfound';
  return reVerify.told !== null ? 'found' : null;
}

export function DomainRow({
  domain,
  dnsTargets,
  disabled,
  busy,
  refusal = null,
  reveal = false,
  onRevealed = () => undefined,
  platformAddress,
  onShowPlans,
  onVerify,
  onPrincipal,
  onRemove,
}: DomainRowProps): JSX.Element {
  const { copy } = useDomainsScreen();
  const pending = domain.status !== 'ACTIVE';
  const live = liveCopyOf(domain, copy);
  const place = useFocusPlace();
  const reVerify = useReVerifyFound(domain, busy, isVerifyRefusal(refusal));
  const { answered, told } = useRowRefusal(refusal, live !== undefined);
  const actions = (
    <DomainActions
      domain={domain}
      pending={pending}
      live={live !== undefined}
      busy={busy}
      disabled={disabled}
      answer={actionsAnswer(answered, reVerify)}
      reVerify={reVerify}
      row={place}
      onShowPlans={onShowPlans}
      onVerify={() => onVerify(reVerify.ask())}
      onRemove={onRemove}
    />
  );
  // A domain taken down answers at neither name: no principal to pick until it is back.
  const principal = live !== undefined && isTakenDown(domain) ? null : (
    <RowPrincipal domain={domain} busy={busy} disabled={disabled} onPick={onPrincipal} />
  );

  return (
    <RowFrame domain={domain} place={place} reveal={reveal} onRevealed={onRevealed}>
      <Stack gap={1.5}>
        <RowHeading domain={domain} />

        {live !== undefined ? (
          // The live row, as drawn (FUT-6499): its checks, what still needs doing, the
          // answer and the buttons, then where it answers.
          <>
            {/* Each record it needs sits in its check: one warning per problem, not three (FUT-9526). */}
            <ActiveChecks domain={domain} copy={live} platformAddress={platformAddress} dnsTargets={dnsTargets} txtMissing={reVerify.missing} />
            <ReVerifyAnswer domain={domain} reVerify={reVerify} refusal={answered} platformAddress={platformAddress} />
            {told('other')}
            {actions}
            {principal}
            {told('principal')}
            <AnswersLine domain={domain} />
          </>
        ) : (
          <>
            {principal}
            <EdgePrincipalLine domain={domain} pending={pending} />
            {told('principal')}
            <RowRecords domain={domain} dnsTargets={dnsTargets} />
            <AnswersLine domain={domain} />

            {told('other')}
            {actions}
          </>
        )}
      </Stack>
    </RowFrame>
  );
}
