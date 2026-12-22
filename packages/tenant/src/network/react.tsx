/**
 * `createWebTenantNetwork(config) → { NetworkScreen }` — the network's screen,
 * adopted through the wiring's `surface` capability.
 *
 * SKELETON: the screen shows one heading, the host's words, so the surface is
 * reachable where the host mounts it; the tree and its panels replace it in a
 * later slice. Behind the host's closed flag: `isEnabled()` false renders
 * nothing at all. Every word is the host's (`copy`): the package ships none.
 */
import type { JSX } from 'react';

import { Box } from '@12-apps/ui/layout/Box';
import { Heading } from '@12-apps/ui/typography/Heading';

import { TenantConfigError } from '../validate';

/** The screen's words, all required: the host's language and vocabulary. */
export interface TenantNetworkCopy {
  /** The screen's heading. */
  heading: string;
}

export interface TenantNetworkWebConfig {
  /** The closed feature flag, read by the host on every render. `false` hides the screen. */
  isEnabled(): boolean;
  copy: TenantNetworkCopy;
}

export interface TenantNetworkSurface {
  NetworkScreen: () => JSX.Element | null;
}

function assertWebConfig(config: TenantNetworkWebConfig): void {
  if (config === null || typeof config !== 'object') {
    throw new TenantConfigError('network', 'is required');
  }
  if (typeof config.isEnabled !== 'function') {
    throw new TenantConfigError('network.isEnabled', 'must be a function');
  }
  if (typeof config.copy?.heading !== 'string' || config.copy.heading.trim() === '') {
    throw new TenantConfigError('network.copy.heading', 'must be a non-empty string');
  }
}

export function createWebTenantNetwork(config: TenantNetworkWebConfig): TenantNetworkSurface {
  assertWebConfig(config);
  const { copy } = config;
  function NetworkScreen(): JSX.Element | null {
    if (!config.isEnabled()) return null;
    return (
      <Box component="section" dataTestId="tenant-network">
        <Heading level="h1">{copy.heading}</Heading>
      </Box>
    );
  }
  return { NetworkScreen };
}
