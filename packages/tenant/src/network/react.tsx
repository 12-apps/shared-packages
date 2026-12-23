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

import { TenantConfigError } from '../validate';
import type { TenantNetworkClient, TenantNetworkTreePlace } from './client-types';
import { assertNetworkCopy, type TenantNetworkCopy } from './screen/copy';
import { assertUnitCopy, type TenantNetworkUnitCopy } from './screen/unit-copy';
import { assertSwitcherCopy, type TenantNetworkSwitcherCopy } from './screen/switcher-copy';
import { createSwitcher, type TenantNetworkSwitcherProps } from './screen/switcher';
import { NetworkTree } from './screen/tree';

export type * from './client-types';
export type { TenantNetworkCopy, TenantNetworkDoneCopy, TenantNetworkRefusalCopy } from './screen/copy';
export type { TenantNetworkUnitCopy } from './screen/unit-copy';
export type { TenantNetworkSwitcherCopy } from './screen/switcher-copy';
export type { TenantNetworkSwitcherProps } from './screen/switcher';
export type { TenantSwitcherChoice, TenantSwitcherPlace } from './screen/switcher-model';
export { rememberPlace } from './screen/switcher-model';

/** The unit panels' half of the config: their words and the host's address scheme. */
export interface TenantNetworkUnitsConfig {
  /** Every word the unit panels show. */
  copy: TenantNetworkUnitCopy;
  /** The address a new unit is proposed, from its name and where it sits, until the person types one. */
  addressFor(input: { readonly name: string; readonly parent: TenantNetworkTreePlace }): string;
  /** What the person typed in the address, made a valid address as they type (accents, spaces, capitals). */
  normalizeAddress(typed: string): string;
  /**
   * The typed address in its final form, the one checked and written: what
   * `normalizeAddress` keeps for the next word while typing (a separator at
   * the end) is taken off here. A proposed address is already final.
   */
  finalizeAddress(typed: string): string;
}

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
  /**
   * The unit panels. Given, the toolbar adds a unit and each unit the
   * caller manages has its edit; the client must then answer `checkAddress`.
   */
  units?: TenantNetworkUnitsConfig;
  /**
   * The switcher. Given, the surface also returns `Switcher`, the top bar's
   * button that opens the places the person can go to, read through the same
   * `readTree`; where to go is the host's (`onChoose`).
   */
  switcher?: TenantNetworkSwitcherConfig;
}

/** The switcher's half of the config: its words (the counts, the toggle and "close" are the network copy's). */
export interface TenantNetworkSwitcherConfig {
  copy: TenantNetworkSwitcherCopy;
}

export interface TenantNetworkSurface {
  NetworkScreen: () => JSX.Element | null;
  /** Present only when the config gives `switcher`. */
  Switcher?: (props: TenantNetworkSwitcherProps) => JSX.Element | null;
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
  if (config.units !== undefined) assertUnitsConfig(config.units, client as Record<string, unknown>);
  if (config.switcher !== undefined) {
    const switcher: unknown = config.switcher;
    if (switcher === null || typeof switcher !== 'object') {
      throw new TenantConfigError('network.switcher', 'must be an object');
    }
    assertSwitcherCopy((switcher as Record<string, unknown>).copy, 'network.switcher.copy');
  }
}

function assertUnitsConfig(units: TenantNetworkUnitsConfig, client: Record<string, unknown>): void {
  if (units === null || typeof units !== 'object') throw new TenantConfigError('network.units', 'must be an object');
  for (const key of ['addressFor', 'normalizeAddress', 'finalizeAddress'] as const) {
    if (typeof units[key] !== 'function') throw new TenantConfigError(`network.units.${key}`, 'must be a function');
  }
  assertUnitCopy(units.copy, 'network.units.copy');
  if (typeof client.checkAddress !== 'function') {
    throw new TenantConfigError('network.client.checkAddress', 'must be a function when units is given');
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
  if (config.switcher === undefined) return { NetworkScreen };
  return { NetworkScreen, Switcher: createSwitcher(config, config.switcher.copy) };
}
