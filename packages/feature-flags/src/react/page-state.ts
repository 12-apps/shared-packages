/**
 * What the management screen knows and does, with nothing about how it is
 * drawn (`page.tsx`).
 */

import { useCallback, useEffect, useState } from "react";

import type { FlagSummary, GrantView, OrphanGrantSummary } from "../index";
import type { FeatureFlagsApiClient, GrantsPage } from "./api";
import type { FeatureFlagsCopy } from "./copy";

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim() !== "" ? error.message : fallback;
}

export interface FlagsState {
  flags: readonly FlagSummary[] | null;
  orphans: readonly OrphanGrantSummary[];
  selected: string | null;
  page: number;
  grants: GrantsPage | null;
  error: string | null;
  busy: boolean;
  select: (key: string) => void;
  setPage: (update: (current: number) => number) => void;
  /** Resolves to whether the write landed; it never rejects. */
  run: (work: () => Promise<unknown>) => Promise<boolean>;
}

export function useFlagsState(api: FeatureFlagsApiClient, copy: FeatureFlagsCopy): FlagsState {
  const [flags, setFlags] = useState<readonly FlagSummary[] | null>(null);
  const [orphans, setOrphans] = useState<readonly OrphanGrantSummary[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [grants, setGrants] = useState<GrantsPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Writes bump this so both effects refetch — the whole cache policy.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api
      .listFlags()
      .then((result) => {
        if (cancelled) return;
        setFlags(result.flags);
        setOrphans(result.orphans);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(messageOf(cause, copy.loadError));
      });
    return () => {
      cancelled = true;
    };
  }, [api, copy.loadError, version]);

  useEffect(() => {
    if (selected === null) return undefined;
    let cancelled = false;
    setGrants(null);
    api
      .listGrants(selected, page)
      .then((result) => {
        if (!cancelled) setGrants(result);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(messageOf(cause, copy.loadError));
      });
    return () => {
      cancelled = true;
    };
  }, [api, copy.loadError, selected, page, version]);

  const run = useCallback(
    (work: () => Promise<unknown>): Promise<boolean> => {
      setBusy(true);
      setError(null);
      return work()
        .then(() => {
          setVersion((current) => current + 1);
          return true;
        })
        .catch((cause: unknown) => {
          setError(messageOf(cause, copy.loadError));
          return false;
        })
        .finally(() => setBusy(false));
    },
    [copy.loadError],
  );

  const select = useCallback((key: string): void => {
    setSelected(key);
    setPage(1);
    setError(null);
  }, []);

  return { flags, orphans, selected, page, grants, error, busy, select, setPage, run };
}

export function pageCount(grants: GrantsPage): number {
  return Math.max(1, Math.ceil(grants.total / grants.perPage));
}

/** The three writes on the selected flag, each refetching when it lands. */
export function grantActions(
  api: FeatureFlagsApiClient,
  state: FlagsState,
  selected: string,
): {
  add: (email: string, note: string) => Promise<boolean>;
  toggle: (grant: GrantView) => void;
  revoke: (grant: GrantView) => void;
} {
  return {
    add: (email, note) =>
      state.run(() => api.grantByEmail(selected, note.trim() === "" ? { email } : { email, note })),
    toggle: (grant) =>
      void state.run(() => api.setGrant(selected, grant.userId, { enabled: !grant.enabled })),
    revoke: (grant) => void state.run(() => api.revoke(selected, grant.userId)),
  };
}
