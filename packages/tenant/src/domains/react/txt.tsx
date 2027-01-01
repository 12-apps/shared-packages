/**
 * A live domain whose TXT record left the provider (FUT-9526): seven days
 * counted from when it was first missed, then the domain is taken down. The
 * row says which of the three it is in (seen, missing, taken down), how many
 * of the seven days went by, and what a re-verify found.
 */
import { useEffect, useState, type JSX } from 'react';

import { Progress } from '@12-apps/ui/data-display/Progress';
import { Text } from '@12-apps/ui/typography/Text';

import type { TxtPresence } from '../port';
import type { TenantDomainItem } from './context';
import type { TenantDomainTxtCopy } from './copy';

/** How long a domain stays up without its TXT record. */
const TXT_GRACE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Where the domain's TXT record stands, as the row draws it. */
export type TxtState =
  | { kind: 'seen' }
  | { kind: 'missing'; since: string; until: string }
  | { kind: 'down'; at: string };

/** Taken down for the missing TXT record: FAILED, with the time it went down. */
export function isTakenDown(domain: TenantDomainItem): boolean {
  return domain.status === 'FAILED' && typeof domain.takenDownAt === 'string';
}

/** When a domain missing its record since `since` is taken down: seven days on. */
function takedownDate(since: string): string {
  return new Date(Date.parse(since) + TXT_GRACE_DAYS * DAY_MS).toISOString();
}

export function txtStateOf(domain: TenantDomainItem): TxtState {
  if (isTakenDown(domain)) return { kind: 'down', at: domain.takenDownAt as string };
  if (domain.status === 'ACTIVE' && typeof domain.txtMissingSince === 'string') {
    return { kind: 'missing', since: domain.txtMissingSince, until: takedownDate(domain.txtMissingSince) };
  }
  return { kind: 'seen' };
}

/** Whole days the record has been missing at `now`, 0 on the first day, never past seven. */
function daysMissing(since: string, now: number): number {
  const days = Math.floor((now - Date.parse(since)) / DAY_MS);
  return Math.min(TXT_GRACE_DAYS, Math.max(0, days));
}

/**
 * The time now, moved on when the count of days changes: one timer, to the
 * next whole day after `since`, never one ticking over the whole row.
 */
function useNowByDay(since: string): number {
  const [clock, setClock] = useState(() => ({ since, now: Date.now() }));
  // A new start is read against the time now, never the clock of the old one (frozen past its seven days).
  if (clock.since !== since) setClock({ since, now: Date.now() });
  const { now } = clock;
  useEffect(() => {
    const elapsed = now - Date.parse(since);
    if (elapsed >= TXT_GRACE_DAYS * DAY_MS) return undefined;
    const next = DAY_MS - (((elapsed % DAY_MS) + DAY_MS) % DAY_MS);
    const timer = setTimeout(() => setClock({ since, now: Date.now() }), next);
    return () => clearTimeout(timer);
  }, [now, since]);
  return now;
}

/**
 * The seven-day bar and the line under it, drawn only: the line says it in
 * words. A segmented bar fills `floor(value / 100 * segments)` segments, so
 * the value aims at the middle of the segment to fill none short.
 */
function DaysBar({ days, tone, caption }: { days: number; tone: 'warning' | 'danger'; caption: string }): JSX.Element {
  const value = Math.min(100, ((days + 0.5) / TXT_GRACE_DAYS) * 100);
  return (
    <>
      <Progress
        variant="segmented"
        segments={TXT_GRACE_DAYS}
        value={days === 0 ? 0 : value}
        color={tone}
        size="sm"
        aria-hidden
        dataTestId="domain-txt-days-bar"
      />
      <Text variant="caption" size="xs" data-testid="domain-txt-days" data-days={days}>
        {caption}
      </Text>
    </>
  );
}

/**
 * A host's sentence with the values the row handed it set in bold, wherever it
 * has them (the prototype bolds the date, each name and the platform address).
 * The longest value is tried first, so `www.` + a name never splits on the name.
 */
function Emphasized({ text, marks }: { text: string; marks: readonly (string | null)[] }): JSX.Element {
  const found = [...new Set(marks.filter((mark): mark is string => mark !== null && mark !== ''))].sort(
    (a, b) => b.length - a.length,
  );
  if (found.length === 0) return <>{text}</>;
  const pattern = new RegExp(`(${found.map((mark) => mark.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`);
  return (
    <>
      {text.split(pattern).map((part, at) =>
        // split with one capture group: the odd parts are the marks.
        at % 2 === 1 ? (
          <Text key={at} as="span" variant="body" size="sm" weight="semibold">
            {part}
          </Text>
        ) : (
          part
        ),
      )}
    </>
  );
}

/**
 * The missing record's count: the date it goes down, the days left, the bar
 * and its line. Its own component, so only it follows the clock.
 */
export function TxtMissingCount({
  since,
  until,
  hostnames,
  copy,
}: {
  since: string;
  until: string;
  hostnames: readonly string[];
  copy: TenantDomainTxtCopy;
}): JSX.Element {
  const now = useNowByDay(since);
  const days = daysMissing(since, now);
  const caption = days === 0 ? copy.txtMissingStarted : copy.txtMissingDays(days);
  const untilWords = copy.txtMissingDate(until);
  return (
    <>
      <Text variant="body" size="sm" wrapAnywhere data-testid="domain-txt-missing-body">
        <Emphasized
          text={copy.txtMissingBody(untilWords, TXT_GRACE_DAYS - days, hostnames)}
          marks={[untilWords, ...hostnames]}
        />
      </Text>
      <DaysBar days={days} tone="warning" caption={caption} />
      {days >= TXT_GRACE_DAYS ? (
        <Text variant="caption" size="xs" wrapAnywhere data-testid="domain-txt-due">
          {copy.txtMissingDue}
        </Text>
      ) : null}
    </>
  );
}

/** A taken-down domain's line and its full bar. */
export function TakenDownBody({
  hostnames,
  platformAddress,
  copy,
}: {
  hostnames: readonly string[];
  platformAddress: string | null;
  copy: TenantDomainTxtCopy;
}): JSX.Element {
  return (
    <>
      <Text variant="body" size="sm" wrapAnywhere data-testid="domain-txt-down-body">
        <Emphasized text={copy.takenDownBody(hostnames, platformAddress)} marks={[...hostnames, platformAddress]} />
      </Text>
      <DaysBar days={TXT_GRACE_DAYS} tone="danger" caption={copy.txtMissingDays(TXT_GRACE_DAYS)} />
    </>
  );
}

/** What a re-verify told about the TXT record, in the row's own words. */
export type TxtAnswer =
  | { kind: 'found' }
  | { kind: 'firstMiss' }
  | { kind: 'stillMissing'; until: string }
  | { kind: 'stillDown' }
  | { kind: 'unknown' };

/**
 * Where a row stands for an answer: its TXT state, with the takedown date a
 * count runs to. `other` is a row that is not live (a pending or failed claim),
 * which draws no answer. `seenAt` is the last-seen time: another one is not
 * another row, it only tells a first miss that the record was seen since.
 */
export interface TxtRow {
  kind: TxtState['kind'] | 'other';
  until: string | null;
  seenAt: string | null;
}

export function txtRowOf(domain: TenantDomainItem): TxtRow {
  const txt = txtStateOf(domain);
  const seenAt = domain.verifiedAt;
  if (txt.kind === 'missing') return { kind: txt.kind, until: txt.until, seenAt };
  return { kind: txt.kind === 'seen' && domain.status !== 'ACTIVE' ? 'other' : txt.kind, until: null, seenAt };
}

export const sameTxtRow = (a: TxtRow, b: TxtRow): boolean => a.kind === b.kind && a.until === b.until;

/** The answer to tell for what the verify saw (`txt`), read against the row at the tap, not against the re-read. */
export function txtAnswerOf(txt: TxtPresence, tap: TxtRow): TxtAnswer {
  if (txt === 'present') return { kind: 'found' };
  if (txt === 'unknown') return { kind: 'unknown' };
  if (tap.kind === 'down') return { kind: 'stillDown' };
  if (tap.until !== null) return { kind: 'stillMissing', until: tap.until };
  return { kind: 'firstMiss' };
}

/**
 * The row an answer speaks of (FUT-9769); the answer is over on any other.
 * Found and a live row's first miss move the row, so they speak of the one they
 * lead to, and of none yet (null) while the row is still the tapped one. A row
 * that went elsewhere, or a record seen again after its first miss, leaves them
 * the state they lead to, which the row is not. Every other answer leaves the
 * row as it was at the tap.
 */
export function txtRowTold(answer: TxtAnswer, tap: TxtRow, row: TxtRow): TxtRow | null {
  const leadsTo = answer.kind === 'found' ? 'seen' : answer.kind === 'firstMiss' && tap.kind === 'seen' ? 'missing' : null;
  if (leadsTo === null) return tap;
  if (row.kind === leadsTo) return row;
  const waits = sameTxtRow(row, tap) && (answer.kind === 'found' || row.seenAt === tap.seenAt);
  return waits ? null : { kind: leadsTo, until: null, seenAt: null };
}
