'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { PaginationWire, RbacApiClient, RoleListRowWire } from './api';
import { reportError } from './network-team/report-error';
import type { NetworkErrorReporter } from './network-team/types';
import { useLatestRead } from './use-latest-read';
import { toRoleRow, type RoleRow, type RoleSeedDefault } from './role-grid-config';

/**
 * The catalog's read. A hand-rolled loader for the same reason the roster's is:
 * a host on any query library — or none — must be able to mount this surface,
 * and taking one as a peer would decide for them.
 */

interface RolesData {
  rows: RoleRow[];
  pagination: PaginationWire | null;
  /** True only for the FIRST load; a refetch keeps the previous page on screen. */
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useRolesData(
  api: RbacApiClient,
  search: string,
  seeds: ReadonlyMap<string, RoleSeedDefault>,
  loadFailed: string,
  enabled: boolean,
  onError?: NetworkErrorReporter,
): RolesData {
  const [page, setPage] = useState<{
    data: RoleListRowWire[];
    pagination: PaginationWire;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const reads = useLatestRead();
  // The newest reporter, kept out of the read's dependencies: a host that
  // passes an inline arrow must not set off a read on every render.
  const reporter = useRef(onError);
  useEffect(() => {
    reporter.current = onError;
  }, [onError]);

  useEffect(() => {
    // The endpoint refuses an actor without the gate — don't fetch just to fail.
    if (!enabled) return;
    const ticket = reads.claim();
    api
      .listRoles(search)
      .then((next) => {
        if (!reads.isCurrent(ticket)) return;
        setPage(next);
        setError(null);
      })
      .catch((failure: unknown) => {
        // A read the screen moved past is no failure it shows, nor one it reports.
        if (!reads.isCurrent(ticket)) return;
        setError(loadFailed);
        reportError(reporter.current, failure, 'roles-load');
      });
  }, [api, search, nonce, loadFailed, enabled]);

  const rows = useMemo(
    () => (page ? page.data.map((record) => toRoleRow(record, seeds)) : []),
    [page, seeds],
  );

  return {
    rows,
    pagination: page?.pagination ?? null,
    loading: enabled && page === null && error === null,
    error,
    refresh: useCallback(() => setNonce((value) => value + 1), []),
  };
}
