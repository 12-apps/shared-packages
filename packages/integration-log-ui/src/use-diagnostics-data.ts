/**
 * The screen's three reads, each a small state machine the views render:
 * `loading` → `ready` | `error`, with `retry` and, where the reader pages,
 * `loadMore`. A response that arrives after its inputs changed is dropped,
 * so a slow 48 h summary can never overwrite the 1 h one the operator chose
 * after it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CorrelationRef, IntegrationAttempt } from '@12-apps/integration-log';
import {
  MAX_SUMMARY_GROUPS,
  type FailureGroup,
  type SummaryWindow,
} from '@12-apps/integration-log/query';

import type { IntegrationDiagnosticsClient, TenantOption } from './client';
import { belongsToGroup, groupKey, windowRange, type WindowHours } from './format';

export type LoadStatus = 'loading' | 'ready' | 'error';

/** Groups asked for per page; "load more" widens the limit up to the reader's cap. */
const GROUP_PAGE = 50;
/**
 * A group's attempts are looked for in at most this many list pages of this size. The list read
 * cannot filter by error class, so a sibling class of the same operation shares the budget.
 */
const GROUP_ATTEMPT_PAGES = 5;
const GROUP_ATTEMPT_PAGE_SIZE = 100;
/** The most rows scanned for one group, and so the most attempts it can list. */
export const GROUP_ATTEMPTS_CAP = GROUP_ATTEMPT_PAGES * GROUP_ATTEMPT_PAGE_SIZE;
const TIMELINE_PAGE = 100;

interface FailureGroupsInput {
  readonly client: IntegrationDiagnosticsClient;
  readonly hours: WindowHours;
  readonly tenantId: string | undefined;
  readonly integration: string | undefined;
  readonly now: () => Date;
}

export interface FailureGroupsState {
  readonly status: LoadStatus;
  readonly groups: readonly FailureGroup[];
  /** The window the groups were read over: the detail reads the same one. */
  readonly window: SummaryWindow | null;
  readonly canLoadMore: boolean;
  readonly loadingMore: boolean;
  loadMore(): void;
  retry(): void;
}

interface GroupsResult {
  /** The question (window and filters) this result answers. */
  readonly question: string;
  readonly status: LoadStatus;
  readonly groups: readonly FailureGroup[];
  readonly window: SummaryWindow | null;
  readonly limit: number;
}

const groupsLoading = (question: string): GroupsResult => ({ question, status: 'loading', groups: [], window: null, limit: 0 });

export function useFailureGroups(input: FailureGroupsInput): FailureGroupsState {
  const { client, hours, tenantId, integration } = input;
  // Read through a ref: a host passing an inline clock must not refetch on every render.
  const nowRef = useRef(input.now);
  nowRef.current = input.now;
  const question = JSON.stringify([hours, tenantId ?? null, integration ?? null]);
  // The limit belongs to ONE question: a new window or filter starts from the first page.
  const [paging, setPaging] = useState({ question, limit: GROUP_PAGE });
  const limit = paging.question === question ? paging.limit : GROUP_PAGE;
  const [retries, setRetries] = useState(0);
  const [stored, setResult] = useState<GroupsResult>(() => groupsLoading(question));

  useEffect(() => {
    let live = true;
    const range = windowRange(hours, nowRef.current());
    // Loading more keeps the rows on screen; a new question (or a retry) starts empty.
    if (limit === GROUP_PAGE) setResult(groupsLoading(question));
    const filters = { ...(tenantId ? { tenantId } : {}), ...(integration ? { integration } : {}) };
    client.failureSummary(range, filters, { limit }).then(
      (groups) => {
        if (live) setResult({ question, status: 'ready', groups, window: range, limit });
      },
      () => {
        if (live) setResult({ ...groupsLoading(question), status: 'error' });
      },
    );
    return () => {
      live = false;
    };
  }, [client, question, hours, tenantId, integration, limit, retries]);

  // The render between a new question and its effect must not show the old window's rows.
  const result = stored.question === question ? stored : groupsLoading(question);
  const loadingMore = result.status === 'ready' && result.limit < limit;
  const canLoadMore =
    result.status === 'ready' &&
    !loadingMore &&
    result.groups.length >= result.limit &&
    result.limit < MAX_SUMMARY_GROUPS;
  return {
    status: result.status,
    groups: result.groups,
    window: result.window,
    canLoadMore,
    loadingMore,
    loadMore: () =>
      setPaging({ question, limit: Math.min(limit + GROUP_PAGE, MAX_SUMMARY_GROUPS) }),
    retry: () => setRetries((n) => n + 1),
  };
}

export interface GroupAttemptsState {
  readonly status: LoadStatus;
  /** Every attempt of the group still in the window, newest first; empty when all were pruned since the summary. */
  readonly attempts: readonly IntegrationAttempt[];
  /** True when the scan stopped at {@link GROUP_ATTEMPTS_CAP} rows with attempts of the group left unread. */
  readonly truncated: boolean;
  retry(): void;
}

/**
 * The group's attempts, newest first: the list read with the group's filters,
 * page after page, until the group's count is reached, the reader has no more,
 * or {@link GROUP_ATTEMPTS_CAP} attempts are held.
 */
async function readGroupAttempts(
  client: IntegrationDiagnosticsClient,
  group: FailureGroup,
  window: SummaryWindow,
  tenantId: string | undefined,
): Promise<{ attempts: IntegrationAttempt[]; truncated: boolean }> {
  const filters = {
    integration: group.integration,
    operation: group.operation,
    outcome: [group.outcome],
    from: window.from,
    to: window.to,
    ...(tenantId ? { tenantId } : {}),
  };
  const attempts: IntegrationAttempt[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < GROUP_ATTEMPT_PAGES; page += 1) {
    const result = await client.list(filters, { limit: GROUP_ATTEMPT_PAGE_SIZE, cursor });
    attempts.push(...result.items.filter((item) => belongsToGroup(item, group)));
    // A row recorded after the summary (a timeout written when it ended) may be read too: it is listed.
    if (attempts.length >= group.count || !result.nextCursor) return { attempts, truncated: false };
    cursor = result.nextCursor;
  }
  return { attempts, truncated: true };
}

interface GroupAttemptsResult {
  /** The group, window and store this result answers. */
  readonly key: string | null;
  readonly status: LoadStatus;
  readonly attempts: readonly IntegrationAttempt[];
  readonly truncated: boolean;
}

const NO_ATTEMPTS: readonly IntegrationAttempt[] = [];

export function useGroupAttempts(
  client: IntegrationDiagnosticsClient,
  group: FailureGroup | null,
  window: SummaryWindow | null,
  tenantId: string | undefined,
): GroupAttemptsState {
  // Keyed by value: a refetched summary with the same group does not re-read the attempts.
  const key =
    group && window
      ? JSON.stringify([groupKey(group), window.from.getTime(), window.to.getTime(), tenantId ?? null])
      : null;
  const [stored, setState] = useState<GroupAttemptsResult>({ key: null, status: 'loading', attempts: NO_ATTEMPTS, truncated: false });
  const [retries, setRetries] = useState(0);

  useEffect(() => {
    if (!group || !window) return undefined;
    let live = true;
    setState({ key, status: 'loading', attempts: NO_ATTEMPTS, truncated: false });
    readGroupAttempts(client, group, window, tenantId).then(
      (found) => {
        if (live) setState({ key, status: 'ready', ...found });
      },
      () => {
        if (live) setState({ key, status: 'error', attempts: NO_ATTEMPTS, truncated: false });
      },
    );
    return () => {
      live = false;
    };
    // `key` carries the group, the window and the store by value.
  }, [client, key, retries]);

  // Never the previous group's attempts under the new selection, not even for one frame.
  const current = stored.key === key ? stored : { status: 'loading' as const, attempts: NO_ATTEMPTS, truncated: false };
  return {
    status: current.status,
    attempts: current.attempts,
    truncated: current.truncated,
    retry: () => setRetries((n) => n + 1),
  };
}

export interface TimelineState {
  readonly status: LoadStatus;
  readonly attempts: readonly IntegrationAttempt[];
  readonly canLoadMore: boolean;
  readonly loadingMore: boolean;
  /** The last "load more" failed: the rows stay, and loading more again retries it. */
  readonly moreFailed: boolean;
  loadMore(): void;
  retry(): void;
}

interface TimelineData {
  /** The correlation id and store this data was read for. */
  identity: string | null;
  status: LoadStatus;
  attempts: readonly IntegrationAttempt[];
  nextCursor: string | null;
  loadingMore: boolean;
  moreFailed: boolean;
}

const timelineLoading = (identity: string | null): TimelineData => ({
  identity,
  status: 'loading',
  attempts: [],
  nextCursor: null,
  loadingMore: false,
  moreFailed: false,
});

/** Every attempt for one correlation id, oldest first; idle while `ref` is null. */
export function useTimeline(
  client: IntegrationDiagnosticsClient,
  ref: CorrelationRef | null,
  tenantId: string | null,
): TimelineState {
  const kind = ref?.kind;
  const value = ref?.value;
  const identity = kind === undefined ? null : JSON.stringify([kind, value, tenantId]);
  const [stored, setData] = useState<TimelineData>(() => timelineLoading(identity));
  const [retries, setRetries] = useState(0);
  // Bumped by every first-page read: a page (first or more) from an older read is dropped.
  const generation = useRef(0);

  const read = useCallback(
    (cursor: string | null) =>
      client.timeline(
        { kind: kind ?? '', value: value ?? '' },
        { order: 'asc', limit: TIMELINE_PAGE, cursor, ...(tenantId ? { tenantId } : {}) },
      ),
    [client, kind, value, tenantId],
  );

  useEffect(() => {
    if (identity === null) return undefined;
    generation.current += 1;
    const mine = generation.current;
    setData(timelineLoading(identity));
    read(null).then(
      (page) => {
        if (generation.current !== mine) return;
        setData({ ...timelineLoading(identity), status: 'ready', attempts: page.attempts, nextCursor: page.nextCursor });
      },
      () => {
        if (generation.current === mine) setData({ ...timelineLoading(identity), status: 'error' });
      },
    );
    return () => {
      // A read whose id or store changed, or that unmounted, is never applied.
      generation.current += 1;
    };
  }, [read, identity, retries]);

  const data = stored.identity === identity ? stored : timelineLoading(identity);

  const loadMore = (): void => {
    const cursor = data.nextCursor;
    if (!cursor || data.loadingMore) return;
    const mine = generation.current;
    setData((current) => ({ ...current, loadingMore: true, moreFailed: false }));
    read(cursor).then(
      (page) => {
        if (generation.current !== mine) return;
        setData((current) => ({
          ...current,
          attempts: [...current.attempts, ...page.attempts],
          nextCursor: page.nextCursor,
          loadingMore: false,
        }));
      },
      () => {
        if (generation.current === mine) setData((current) => ({ ...current, loadingMore: false, moreFailed: true }));
      },
    );
  };

  return {
    status: data.status,
    attempts: data.attempts,
    canLoadMore: data.status === 'ready' && data.nextCursor !== null,
    loadingMore: data.loadingMore,
    moreFailed: data.moreFailed,
    loadMore,
    retry: () => setRetries((n) => n + 1),
  };
}

/** The store list for the filter; empty (and the filter hidden) when the client offers none. */
export function useTenants(client: IntegrationDiagnosticsClient): readonly TenantOption[] {
  const [tenants, setTenants] = useState<readonly TenantOption[]>([]);
  useEffect(() => {
    if (!client.listTenants) return undefined;
    let live = true;
    client.listTenants().then(
      (list) => {
        if (live) setTenants(list);
      },
      () => {
        // A failed store list leaves the filter on "all stores": the failures still load.
        if (live) setTenants([]);
      },
    );
    return () => {
      live = false;
    };
  }, [client]);
  return tenants;
}
