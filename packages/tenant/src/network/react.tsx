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
 *
 * With `units`, the screen also adds a unit (its name, the
 * address proposed from it and checked live, where it sits, and the optional
 * e-mail of who looks after it, handed to the host's after-create hook in the
 * create row; the package sends nothing) and edits one (its code, and "where
 * it sits" to move it). Without it, the screen is the groups' alone.
 *
 * With `switcher`, the surface also returns `Switcher`: the top bar's button
 * that opens a search, the places opened last, the network's tree and the
 * places outside it. It renders nothing when there is nothing to switch
 * between (no network and one place or none).
 */
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Heading } from '@12-apps/ui/typography/Heading';
import { useRef, type JSX } from 'react';

import { assertWebConfig, type TenantNetworkWebConfig } from './react-config';
import { createSwitcher, type TenantNetworkSwitcherProps } from './screen/switcher';
import { NetworkTree } from './screen/tree';

export type * from './client-types';
export type { TenantNetworkCopy, TenantNetworkDoneCopy, TenantNetworkRefusalCopy } from './screen/copy';
export type { TenantNetworkUnitCopy } from './screen/unit-copy';
export type { TenantNetworkSwitcherCopy } from './screen/switcher-copy';
export type {
  TenantNetworkLiveConfig,
  TenantNetworkSwitcherConfig,
  TenantNetworkUnitsConfig,
  TenantNetworkWebConfig,
} from './react-config';
export type { TenantNetworkSwitcherProps } from './screen/switcher';
export type { TenantSwitcherChoice, TenantSwitcherPlace } from './screen/switcher-model';
export type { TenantSwitcherTriggerShape, TenantSwitcherTriggerSize } from './screen/switcher-trigger';
export { rememberPlace } from './screen/switcher-model';

export interface TenantNetworkSurface {
  NetworkScreen: () => JSX.Element | null;
  /** Present only when the config gives `switcher`. */
  Switcher?: (props: TenantNetworkSwitcherProps) => JSX.Element | null;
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
  if (config.switcher === undefined) return { NetworkScreen };
  return { NetworkScreen, Switcher: createSwitcher(config, config.switcher.copy) };
}
