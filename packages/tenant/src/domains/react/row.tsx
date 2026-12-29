/**
 * One claimed domain: its name and status, a pair's principal address
 * (pending or active; no choice once its `www.` goes through an edge AND points here), the records to publish, the pointing warning, where an
 * active one answers, and the verify / remove buttons.
 */
import { useEffect, useRef, useState, type JSX } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Chip } from '@12-apps/ui/data-display/Chip';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/mui/Box';
import { Stack } from '@12-apps/ui/mui/Stack';
import { Icon } from '@12-apps/ui/icons';
import { Text } from '@12-apps/ui/typography/Text';

import { ActiveChecks } from './checks';
import { usePhoneCopy, useDomainsScreen, type TenantDomainItem } from './context';
import {
  PairPointingRecord,
  PointingRecord,
  PointingWarning,
  VerificationRecord,
  domainName,
  removalConsequence,
  statusLabelFor,
} from './records';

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
  const told = useRef<HTMLDivElement>(null);
  useEffect(() => {
    told.current?.scrollIntoView?.({ block: 'nearest' });
  }, [message]);
  return (
    <Box ref={told} sx={{ alignSelf: 'stretch', scrollMarginBottom: (theme) => theme.spacing(7) }}>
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
 * row's words: while it runs the button says so; a store whose plan leaves it
 * out sees that in the button's place.
 */
function DomainActions({
  domain,
  pending,
  busy,
  disabled,
  answer,
  onShowPlans,
  onVerify,
  onRemove,
}: {
  domain: TenantDomainItem;
  pending: boolean;
  busy: boolean;
  disabled: boolean;
  /** A live row's refused re-verify the row answers itself; `rate` holds the button until it is closed. */
  answer: 'plan' | 'rate' | null;
  onShowPlans?: () => void;
  onVerify: () => void;
  onRemove: () => Promise<void>;
}): JSX.Element {
  const { copy, components } = useDomainsScreen();
  const { ConfirmButton } = components;
  const live = copy.active;
  const reVerify = !pending && live !== undefined;
  return (
    <Stack direction="row" spacing={1}>
      {reVerify && answer === 'plan' ? (
        <Chip
          label={live.planLocked}
          icon={<Icon name="LockOutlined" size="xs" />}
          variant="outlined"
          onClick={onShowPlans}
          dataTestId="domain-verify-plan"
        />
      ) : pending || reVerify ? (
        <Button
          variant="solid"
          color="primary"
          size="sm"
          disabled={disabled || (busy && !reVerify) || answer === 'rate'}
          loading={reVerify && busy}
          onClick={onVerify}
          dataTestId="domain-verify"
        >
          {reVerify && busy ? live.verifying : copy.records.verifyAction}
        </Button>
      ) : null}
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
    </Stack>
  );
}

/**
 * A pair's one-line choice of its principal address, the current one
 * selected. On a pending pair, and on an ACTIVE one too, with one line saying
 * the change applies at once: it flips the redirect, and tapping back undoes
 * it, so no confirmation.
 */
function PrincipalChoice({
  domain,
  busy,
  disabled,
  onPick,
}: {
  domain: TenantDomainItem;
  busy: boolean;
  disabled: boolean;
  onPick: (principal: 'root' | 'www') => void;
}): JSX.Element {
  const { copy, components } = useDomainsScreen();
  const { Segmented } = components;
  const pair = copy.pair;
  const phone = usePhoneCopy();
  const active = domain.status === 'ACTIVE';
  // Said only while the pair answers here: with its DNS elsewhere, no request reaches the redirect yet.
  const saysAtOnce = active && domain.dnsPointsHere !== false;
  return (
    <Stack spacing={0.75} sx={{ maxWidth: '35rem' }} data-testid={active ? 'domain-principal-active' : undefined}>
      <Text variant="caption" size="xs" as="span">
        {pair.principalQuestion}
      </Text>
      {/* A long name breaks INSIDE its part rather than running over the other
          part and out of the card: overflow-wrap is inherited, so it reaches the
          host's widget without styling its insides, and the options keep their
          one row (one question, one line). A short name never breaks. */}
      <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }} data-testid="domain-principal-box">
        <Segmented
          label={pair.principalQuestion}
          value={domain.principal}
          options={[
            { value: 'root', label: phone ? pair.principalRootPhone : domain.hostname },
            { value: 'www', label: phone ? pair.principalWwwPhone : (domain.wwwHostname ?? '') },
          ]}
          disabled={disabled}
          busy={busy}
          dataTestId="domain-principal"
          onPick={onPick}
        />
      </Box>
      {saysAtOnce ? (
        <Text variant="caption" size="xs" as="span" data-testid="domain-principal-change">
          {pair.principalChangeActive}
        </Text>
      ) : null}
    </Stack>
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
    <Text variant="body" size="sm" data-testid="domain-answers" style={{ overflowWrap: 'anywhere' }}>
      {answers.before}
      {strong(domain.principalHostname)}
      {answers.after}
      {redirects.before}
      {other === null ? null : phone ? pair.otherNamePhone(domain.principal) : strong(other)}
      {redirects.after}
    </Text>
  );
}

/** The chip may take a second line rather than lose its end; its title carries the words whole as well. */
const STATUS_CHIP_SX = {
  display: 'inline-flex',
  maxWidth: '100%',
  '& .MuiChip-root': { height: 'auto', maxWidth: '100%' },
  '& .MuiChip-label': { whiteSpace: 'normal', overflowWrap: 'anywhere', py: 0.25 },
} as const;

/**
 * The status pill: amber while it waits or does not answer here yet, green
 * once it serves. OUTLINED, not `soft`: the soft chip inks its label with the
 * colour's dark step, which sinks on a night ground; the outline inks it with
 * the colour's main, measured for text on both grounds.
 */
function StatusChip({ domain }: { domain: TenantDomainItem }): JSX.Element {
  const { copy } = useDomainsScreen();
  const serving = domain.status === 'ACTIVE' && domain.dnsPointsHere !== false;
  const label = statusLabelFor(domain, copy.records);
  return (
    <Box component="span" title={label} sx={STATUS_CHIP_SX}>
      <Chip label={label} size="sm" variant="outlined" color={serving ? 'success' : 'warning'} dataTestId="domain-status" />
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

/**
 * The answer of a live row's re-verify, in the row (FUT-6499): found (the TXT
 * record was seen again, so the last verify time moved), too many tries, or
 * not in the plan. Each closes; a refused one closes its refusal.
 */
function ReVerifyAnswer({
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
  if (refusal?.reason === 'rate') {
    return (
      <Alert
        variant="warning"
        description={live.verifyRate}
        closable
        closeLabel={copy.closeAlert}
        onClose={refusal.onDismiss}
        data-testid={refusal.testId}
      />
    );
  }
  if (refusal?.reason === 'plan') {
    return (
      <Text variant="caption" size="xs" wrapAnywhere data-testid={refusal.testId}>
        {live.planNote}
      </Text>
    );
  }
  if (!found) return null;
  return (
    <Alert
      variant="success"
      description={live.verifyFound}
      closable
      closeLabel={copy.closeAlert}
      onClose={onCloseFound}
      data-testid="domain-verify-found"
    />
  );
}

/**
 * Did the re-verify this row asked for find the TXT record? Only a successful
 * verify writes `verifiedAt`, so a time newer than the one at the tap says so;
 * a verify that did not see it leaves the time as it was.
 */
function useReVerifyFound(domain: TenantDomainItem, busy: boolean) {
  const [asked, setAsked] = useState<{ at: string | null } | null>(null);
  const found = asked !== null && !busy && domain.verifiedAt !== null && domain.verifiedAt !== asked.at;
  return {
    found,
    ask: () => setAsked({ at: domain.verifiedAt }),
    close: () => setAsked(null),
  };
}

/** A restored row is brought into view and focused once the list shows it. */
function useReveal(reveal: boolean, onRevealed: () => void) {
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!reveal) return;
    // Head first (its name and status), the scroll margin above it: on a narrow phone a restored row is taller than the screen.
    row.current?.scrollIntoView?.({ block: 'start' });
    row.current?.focus({ preventScroll: true });
    onRevealed();
  }, [reveal, onRevealed]);
  return row;
}

/**
 * A pair whose `www.` the host serves through an edge: its pointing record is a
 * CNAME (`dnsRecords.pointing`, built by the host).
 */
function servedThroughEdge(domain: TenantDomainItem): boolean {
  return domain.wwwHostname !== null && domain.dnsRecords.pointing.some((record) => record.type === 'CNAME' && record.fqdn === domain.wwwHostname);
}

/** Did the pair's `www.` itself point here at the last check? Without per-name answers, only a folded `true` says so. */
function wwwPointsHere(domain: TenantDomainItem): boolean {
  const www = domain.names?.find((name) => name.hostname === domain.wwwHostname);
  return www === undefined ? domain.dnsPointsHere === true : www.dnsPointsHere === true;
}

/**
 * The edge decides the principal: an edge pair whose `www.` points here. Its
 * root only redirects to `www.`, so the host answers `www.` and there is no
 * choice to offer. Until that `www.` points here the stored choice is what is
 * served, so it stays offered, exactly as without the edge.
 */
function edgeDecidesPrincipal(domain: TenantDomainItem): boolean {
  return servedThroughEdge(domain) && wwwPointsHere(domain);
}

/**
 * The one line that says an edge pair's `www.` will be the main address once
 * both names point here, only while the pair is PENDING: a verify is what
 * checks the names again, so there the promise comes true. Under the choice
 * while the `www.` does not point here yet, in its place once it does. Never
 * on an ACTIVE pair: nothing checks it again, so the line would promise what
 * does not happen, beside an answers line saying where it answers now. Not
 * when the host's pack leaves the optional key out.
 */
function EdgePrincipalLine({ domain, pending }: { domain: TenantDomainItem; pending: boolean }): JSX.Element | null {
  const { copy } = useDomainsScreen();
  const say = copy.pair.edgePrincipalPending;
  if (!pending || say === undefined || domain.wwwHostname === null || !servedThroughEdge(domain)) return null;
  return (
    <Text variant="caption" size="xs" as="span" style={{ overflowWrap: 'anywhere' }} data-testid="domain-principal-edge">
      {say(domain.wwwHostname)}
    </Text>
  );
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
}: {
  domain: TenantDomainItem;
  dnsTargets: string[];
  disabled: boolean;
  /** THIS domain's write is in flight, never another domain's. */
  busy: boolean;
  refusal?: RowRefusalState | null;
  /** Just restored: scroll it into view and focus it. */
  reveal?: boolean;
  onRevealed?: () => void;
  /** The store's platform address, under the live row's third check. */
  platformAddress?: string;
  /** Opens the plans, from a live row whose plan leaves its verify out. */
  onShowPlans?: () => void;
  onVerify: () => void;
  onPrincipal: (principal: 'root' | 'www') => void;
  onRemove: () => Promise<void>;
}): JSX.Element {
  const { copy } = useDomainsScreen();
  const pending = domain.status !== 'ACTIVE';
  const isPair = domain.wwwHostname !== null;
  const row = useReveal(reveal, onRevealed);
  const live = pending ? undefined : copy.active;
  const reVerify = useReVerifyFound(domain, busy);
  // A live row answers a refusal it can name in its own words; anything else is the row's refusal.
  const answered = live !== undefined && refusal?.kind === 'other' && refusal.reason !== undefined ? refusal : null;
  const told = (kind: RowRefusalState['kind']) =>
    refusal !== null && refusal.kind === kind && refusal !== answered ? (
      <RowRefusal message={refusal.message} testId={refusal.testId} onDismiss={refusal.onDismiss} />
    ) : null;
  const actions = (
    <DomainActions
      domain={domain}
      pending={pending}
      busy={busy}
      disabled={disabled}
      answer={answered?.reason ?? null}
      onShowPlans={onShowPlans}
      onVerify={() => {
        reVerify.ask();
        onVerify();
      }}
      onRemove={onRemove}
    />
  );
  const principal =
    isPair && !edgeDecidesPrincipal(domain) ? (
      <PrincipalChoice domain={domain} busy={busy} disabled={disabled} onPick={onPrincipal} />
    ) : null;

  return (
    <Box
      ref={row}
      component="section"
      tabIndex={-1}
      aria-label={domainName(domain, copy.pair)}
      sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 2, scrollMarginBlock: (theme) => theme.spacing(2) }}
      data-testid="domain-row"
    >
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}>
          <Text variant="body" size="sm" weight="semibold" as="span" style={{ overflowWrap: 'anywhere' }}>
            {domainName(domain, copy.pair)}
          </Text>
          <StatusChip domain={domain} />
        </Stack>

        {live !== undefined ? (
          // The live row, as drawn (FUT-6499): its checks, what still needs doing, the
          // answer and the buttons, then where it answers.
          <>
            <ActiveChecks domain={domain} copy={live} platformAddress={platformAddress} />
            <RowRecords domain={domain} dnsTargets={dnsTargets} />
            <ReVerifyAnswer found={reVerify.found} refusal={answered} onCloseFound={reVerify.close} />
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
    </Box>
  );
}
