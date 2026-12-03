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
import { FAILURE_OUTCOMES, belongsToGroup, windowRange, type WindowHours } from './format';

export type LoadStatus = 'loading' | 'ready' | 'error';

/** Groups asked for per page; "load more" widens the limit up to the reader's cap. */
export const GROUP_PAGE = 50;
/** The latest attempt of a group is looked for in at most this many list pages. */
const LATEST_ATTEMPT_PAGES = 3;
const LATEST_ATTEMPT_PAGE_SIZE = 50;
const TIMELINE_PAGE = 100;

export interface FailureGroupsInput {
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
  const [result, setResult] = useState<{
    status: LoadStatus;
    groups: readonly FailureGroup[];
    window: SummaryWindow | null;
    limit: number;
  }>({ status: 'loading', groups: [], window: null, limit: 0 });

  useEffect(() => {
    let live = true;
    const range = windowRange(hours, nowRef.current());
    // Loading more keeps the rows on screen; a new question shows the loading state.
    if (limit === GROUP_PAGE) setResult((current) => ({ ...current, status: 'loading' }));
    const filters = { ...(tenantId ? { tenantId } : {}), ...(integration ? { integration } : {}) };
    client.failureSummary(range, filters, { limit }).then(
      (groups) => {
        if (live) setResult({ status: 'ready', groups, window: range, limit });
      },
      () => {
        if (live) setResult((current) => ({ ...current, status: 'error' }));
      },
    );
    return () => {
      live = false;
    };
  }, [client, hours, tenantId, integration, limit, retries]);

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

export interface LatestAttemptState {
  readonly status: LoadStatus;
  /** Null when no attempt of the group is left in the window (pruned since the summary). */
  readonly attempt: IntegrationAttempt | null;
  retry(): void;
}

async function findLatest(
  client: IntegrationDiagnosticsClient,
  group: FailureGroup,
  window: SummaryWindow,
  tenantId: string | undefined,
): Promise<IntegrationAttempt | null> {
  const filters = {
    integration: group.integration,
    operation: group.operation,
    outcome: FAILURE_OUTCOMES,
    from: window.from,
    to: window.to,
    ...(tenantId ? { tenantId } : {}),
  };
  let cursor: string | null = null;
  for (let page = 0; page < LATEST_ATTEMPT_PAGES; page += 1) {
    const result = await client.list(filters, { limit: LATEST_ATTEMPT_PAGE_SIZE, cursor });
    const found = result.items.find((item) => belongsToGroup(item, group));
    if (found) return found;
    if (!result.nextCursor) return null;
    cursor = result.nextCursor;
  }
  return null;
}

export function useLatestAttempt(
  client: IntegrationDiagnosticsClient,
  group: FailureGroup | null,
  window: SummaryWindow | null,
  tenantId: string | undefined,
): LatestAttemptState {
  const [state, setState] = useState<{ status: LoadStatus; attempt: IntegrationAttempt | null }>({
    status: 'loading',
    attempt: null,
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!group || !window) return undefined;
    let live = true;
    setState({ status: 'loading', attempt: null });
    findLatest(client, group, window, tenantId).then(
      (found) => {
        if (live) setState({ status: 'ready', attempt: found });
      },
      () => {
        if (live) setState({ status: 'error', attempt: null });
      },
    );
    return () => {
      live = false;
    };
  }, [client, group, window, tenantId, attempt]);

  return { ...state, retry: () => setAttempt((n) => n + 1) };
}

export interface TimelineState {
  readonly status: LoadStatus;
  readonly attempts: readonly IntegrationAttempt[];
  readonly canLoadMore: boolean;
  readonly loadingMore: boolean;
  loadMore(): void;
  retry(): void;
}

interface TimelineData {
  status: LoadStatus;
  attempts: readonly IntegrationAttempt[];
  nextCursor: string | null;
  loadingMore: boolean;
}

const TIMELINE_LOADING: TimelineData = { status: 'loading', attempts: [], nextCursor: null, loadingMore: false };

/** Every attempt for one correlation id, oldest first; idle while `ref` is null. */
export function useTimeline(
  client: IntegrationDiagnosticsClient,
  ref: CorrelationRef | null,
  tenantId: string | null,
): TimelineState {
  const [data, setData] = useState<TimelineData>(TIMELINE_LOADING);
  const [attempt, setAttempt] = useState(0);
  const kind = ref?.kind;
  const value = ref?.value;

  const read = useCallback(
    (cursor: string | null) =>
      client.timeline(
        { kind: kind ?? '', value: value ?? '' },
        { order: 'asc', limit: TIMELINE_PAGE, cursor, ...(tenantId ? { tenantId } : {}) },
      ),
    [client, kind, value, tenantId],
  );

  useEffect(() => {
    if (kind === undefined) return undefined;
    let live = true;
    setData(TIMELINE_LOADING);
    read(null).then(
      (page) => {
        if (live) setData({ status: 'ready', attempts: page.attempts, nextCursor: page.nextCursor, loadingMore: false });
      },
      () => {
        if (live) setData({ ...TIMELINE_LOADING, status: 'error' });
      },
    );
    return () => {
      live = false;
    };
  }, [read, kind, attempt]);

  const loadMore = (): void => {
    const cursor = data.nextCursor;
    if (!cursor || data.loadingMore) return;
    setData((current) => ({ ...current, loadingMore: true }));
    read(cursor).then(
      (page) =>
        setData((current) => ({
          status: 'ready',
          attempts: [...current.attempts, ...page.attempts],
          nextCursor: page.nextCursor,
          loadingMore: false,
        })),
      () => setData((current) => ({ ...current, status: 'error', loadingMore: false })),
    );
  };

  return {
    status: data.status,
    attempts: data.attempts,
    canLoadMore: data.status === 'ready' && data.nextCursor !== null,
    loadingMore: data.loadingMore,
    loadMore,
    retry: () => setAttempt((n) => n + 1),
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
