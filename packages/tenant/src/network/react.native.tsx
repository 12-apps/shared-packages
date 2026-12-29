/**
 * `createWebTenantNetwork(config) → { Switcher }` on a device: the same
 * factory, config and types as the web entry (`react.tsx`), the top bar's
 * switcher alone. The network screen (its tree and the panels that change it)
 * is the web's; on a device the surface has no `NetworkScreen`, so a host
 * that mounts one fails to type-check instead of drawing a web screen.
 *
 * The switcher is the same component as on the web, drawn by the ui
 * components' native renderers: its button, the sheet or popover it opens,
 * the search that takes the caret as it opens, and the rows.
 */
import type { JSX } from 'react';

import { assertWebConfig, type TenantNetworkWebConfig } from './react-config';
import { createSwitcher, type TenantNetworkSwitcherProps } from './screen/switcher';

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

/** The device surface: the switcher only, present when the config gives `switcher`. */
export interface TenantNetworkSurface {
  Switcher?: (props: TenantNetworkSwitcherProps) => JSX.Element | null;
}

export function createWebTenantNetwork(config: TenantNetworkWebConfig): TenantNetworkSurface {
  assertWebConfig(config);
  if (config.switcher === undefined) return {};
  return { Switcher: createSwitcher(config, config.switcher.copy) };
}
