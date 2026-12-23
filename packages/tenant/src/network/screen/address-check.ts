/**
 * The live check under a new store's address (E-J2): once the person stops
 * typing, the server is asked whether the address is free where the store
 * will sit. Only the latest question's answer is kept. It is advisory (ADR
 * 0119: the create checks again in its own transaction), so a check that
 * failed or was refused says nothing and never blocks the save.
 */
import { useEffect, useRef, useState } from 'react';

import type { TenantNetworkClient } from '../client-types';

/** What the screen knows about an address. */
export type TenantNetworkAddressState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'free' | 'taken'; readonly address: string };

/** How long the typing must pause before the server is asked. */
export const ADDRESS_CHECK_DELAY_MS = 350;

interface AddressCheckInput {
  readonly client: TenantNetworkClient;
  readonly onError: (error: unknown, context: string) => void;
  readonly parentId: string;
  readonly address: string;
}

export function useAddressCheck({ client, onError, parentId, address }: AddressCheckInput): TenantNetworkAddressState {
  const [state, setState] = useState<TenantNetworkAddressState>({ kind: 'idle' });
  const asked = useRef(0);

  useEffect(() => {
    const question = ++asked.current;
    setState({ kind: 'idle' });
    if (address === '' || parentId === '' || !client.checkAddress) return undefined;
    const check = client.checkAddress.bind(client);
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const answer = await check({ parentId, address });
          if (question !== asked.current || !answer.ok) return;
          setState({ kind: answer.data.free ? 'free' : 'taken', address });
        } catch (error) {
          if (question === asked.current) onError(error, 'tenant-network.check-address');
        }
      })();
    }, ADDRESS_CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [client, onError, parentId, address]);

  return state;
}
