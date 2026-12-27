'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { reportError } from './report-error';

import { buildPlaceTree, type PlaceTree } from './tree';
import type { NetworkErrorReporter, NetworkPlace } from './types';

/**
 * A network screen's one read, over any port that loads places. After a write
 * it reads again: the port's answer is the truth, never a guess of what the
 * server did. A read that fails after the first one keeps what is on screen.
 * A viewer the read is not for (`enabled` false) is never read for: the port
 * would refuse it, and the screen shows nothing of it (FUT-8315).
 */
type NetworkData<Snapshot> =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; snapshot: Snapshot; tree: PlaceTree };

interface NetworkLoad<Snapshot> {
  data: NetworkData<Snapshot>;
  /** Reads again. A first read that failed shows loading while it runs. */
  reload: () => Promise<void>;
  /**
   * A read running after a failed one: the screen keeps the failure and its
   * "Tentar de novo" up, busy, until it answers (U2-R5), so the tap never
   * takes away what was tapped.
   */
  retrying: boolean;
}

export function useNetworkLoad<Snapshot extends { places: readonly NetworkPlace[] } | null>(
  port: { load(): Promise<Snapshot>; onError?: NetworkErrorReporter | undefined },
  enabled = true,
): NetworkLoad<Snapshot> {
  const [data, setData] = useState<NetworkData<Snapshot>>({ status: 'loading' });
  const [hasFailed, setHasFailed] = useState(false);
  if (data.status === 'failed' && !hasFailed) setHasFailed(true);
  const mounted = useRef(true);

  const reload = useCallback(async () => {
    if (!enabled) return;
    setData((current) => (current.status === 'failed' ? { status: 'loading' } : current));
    try {
      const snapshot = await port.load();
      if (mounted.current) setData({ status: 'ready', snapshot, tree: buildPlaceTree(snapshot?.places ?? []) });
    } catch (error) {
      if (!mounted.current) return;
      setData((current) => (current.status === 'ready' ? current : { status: 'failed' }));
      reportError(port.onError, error, 'network-load');
    }
  }, [port, enabled]);

  useEffect(() => {
    mounted.current = true;
    void reload();
    return () => {
      mounted.current = false;
    };
  }, [reload]);

  return { data, reload, retrying: hasFailed && data.status === 'loading' };
}

