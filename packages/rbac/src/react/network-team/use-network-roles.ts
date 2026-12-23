'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import type { NetworkRolesPort, NetworkRolesSnapshot } from './roles-types';
import { buildPlaceTree, type PlaceTree } from './tree';

/**
 * The Papéis tab's one read, read again after a write: the port's answer is
 * the truth. A read that fails after the first one keeps what is on screen.
 */
export type NetworkRolesData =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; snapshot: NetworkRolesSnapshot; tree: PlaceTree };

export function useNetworkRoles(port: NetworkRolesPort): {
  data: NetworkRolesData;
  reload: () => Promise<void>;
} {
  const [data, setData] = useState<NetworkRolesData>({ status: 'loading' });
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
