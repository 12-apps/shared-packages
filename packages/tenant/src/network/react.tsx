/**
 * `createWebTenantNetwork(config) → { NetworkScreen }` — the network's screen,
 * adopted through the wiring's `surface` capability.
 *
 * The tree of the network at any depth (the network, its groups, its units),
 * each row opening and closing in place, and the panels that change it: a
 * new group, a group's name and place and delete, the network's name. Every
 * act is one call to the host's client, applied to the tree from its answer
 * (no re-read) and told through the host's toast.
 *
 * What the host gives: the flag (`isEnabled()` false renders nothing), every
 * word (`copy`, no default), the client that reaches the network endpoints,
 * its toast (`notify`), and the address a new group gets (`addressFor`: a
 * place needs one, and the address scheme is the host's). Each control shows
 * only where the caller may act: a permission AT the place (`canManage`),
 * never a role (ADR 0117).
 */
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Heading } from '@12-apps/ui/typography/Heading';
import { useRef, type JSX } from 'react';

import { TenantConfigError } from '../validate';
import type { TenantNetworkClient, TenantNetworkTreePlace } from './client-types';
import { assertNetworkCopy, type TenantNetworkCopy } from './screen/copy';
import { NetworkTree } from './screen/tree';

export type * from './client-types';
export type { TenantNetworkCopy, TenantNetworkDoneCopy, TenantNetworkRefusalCopy } from './screen/copy';

export interface TenantNetworkWebConfig {
  /** The closed feature flag, read by the host on every render. `false` hides the screen. */
  isEnabled(): boolean;
  /** Every word the screen shows. */
  copy: TenantNetworkCopy;
  /** The network endpoints, through the host's own fetch and session. */
  client: TenantNetworkClient;
  /** The host's own toast (`role="status"`), told after each act. */
  notify(message: string): void;
  /** The address a new group gets, from its name and the place it sits in. */
  addressFor(input: { readonly name: string; readonly parent: TenantNetworkTreePlace }): string;
  /**
   * The host's error reporter: a client call that threw (the connection, or a
   * bug) reaches it with where it happened, then the screen says the
   * connection was lost. Never swallowed.
   */
  onError(error: unknown, context: string): void;
}

export interface TenantNetworkSurface {
  NetworkScreen: () => JSX.Element | null;
}

function assertWebConfig(config: TenantNetworkWebConfig): void {
  if (config === null || typeof config !== 'object') {
    throw new TenantConfigError('network', 'is required');
  }
  for (const key of ['isEnabled', 'notify', 'addressFor', 'onError'] as const) {
    if (typeof config[key] !== 'function') throw new TenantConfigError(`network.${key}`, 'must be a function');
  }
  assertNetworkCopy(config.copy, 'network.copy');
  const client: unknown = config.client;
  if (client === null || typeof client !== 'object') {
    throw new TenantConfigError('network.client', 'is required and missing');
  }
  for (const method of ['readTree', 'writePlaces', 'deletePlace'] as const) {
    if (typeof (client as Record<string, unknown>)[method] !== 'function') {
      throw new TenantConfigError(`network.client.${method}`, 'must be a function');
    }
  }
}

export function createWebTenantNetwork(config: TenantNetworkWebConfig): TenantNetworkSurface {
  assertWebConfig(config);

  function NetworkScreen(): JSX.Element | null {
    const heading = useRef<HTMLHeadingElement | null>(null);
    if (!config.isEnabled()) return null;
    return (
      <Box component="section" dataTestId="tenant-network">
        <Stack gap={2}>
          <Heading level="h1" ref={heading} tabIndex={-1}>
            {config.copy.heading}
          </Heading>
          <NetworkTree config={config} heading={heading} />
        </Stack>
      </Box>
    );
  }
  return { NetworkScreen };
}
