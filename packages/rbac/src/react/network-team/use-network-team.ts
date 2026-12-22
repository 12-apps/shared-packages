'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { buildPlaceTree, type PlaceTree } from './tree';
import type { NetworkTeamPort, NetworkTeamSnapshot } from './types';

/**
 * The screen's one read. After a write the screen reads again: the port's
 * answer is the truth, never a guess of what the server did. A read that
 * fails after the first one keeps what is on screen.
 */
export type NetworkTeamData =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; snapshot: NetworkTeamSnapshot; tree: PlaceTree };

export interface NetworkTeamLoad {
  data: NetworkTeamData;
  /** Reads again. A first read that failed shows loading while it runs. */
  reload: () => Promise<void>;
}

export function useNetworkTeam(port: NetworkTeamPort): NetworkTeamLoad {
  const [data, setData] = useState<NetworkTeamData>({ status: 'loading' });
  const mounted = useRef(true);

  const reload = useCallback(async () => {
    setData((current) => (current.status === 'failed' ? { status: 'loading' } : current));
    try {
      const snapshot = await port.load();
      if (mounted.current) setData({ status: 'ready', snapshot, tree: buildPlaceTree(snapshot.places) });
    } catch {
      if (mounted.current) {
        setData((current) => (current.status === 'ready' ? current : { status: 'failed' }));
      }
    }
  }, [port]);

  useEffect(() => {
    mounted.current = true;
    void reload();
    return () => {
      mounted.current = false;
    };
  }, [reload]);

  return { data, reload };
}
