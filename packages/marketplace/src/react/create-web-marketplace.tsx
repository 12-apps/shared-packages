import type { JSX } from 'react';

import { BoundConnectionsCard, type ConnectionsCardProps } from './connections-card';
import { providerName } from './connection-state';
import { ProviderMark } from './provider-mark';
import { useBoundDisconnect } from './use-disconnect';
import type { MarketplaceWebConfig } from './web-config';
import { createWebOrder, type WebMarketplaceOrder } from './web-order';

export interface WebMarketplace {
  /** "Conexões": one row per marketplace, with Conectar or its ⋮ (Editar conexão or Reconectar, Desconectar). */
  ConnectionsCard: (props: ConnectionsCardProps) => JSX.Element;
  /**
   * Desconectar as a hook: archive, re-read (`refresh`), and a toast with
   * Desfazer. Pass what it returns to {@link ConnectionsCardProps.onDisconnect}.
   */
  useDisconnect: (tenantSlug: string, refresh: () => Promise<void>) => (provider: string) => Promise<void>;
  /** A marketplace's square, its name on a quiet tile. */
  ProviderMark: (props: { provider: string }) => JSX.Element;
  /** The name a person reads for a provider id. */
  providerName: (provider: string) => string;
  /** What the order screen shows of a marketplace order: its notice, fact rows, cancel states and payment line. */
  order: WebMarketplaceOrder;
}

/**
 * The marketplace web half, bound once to a host: its marketplaces, words,
 * HTTP surface, toast and settings panel. The host keeps config, copy and
 * binding; every screen is here.
 */
export function createWebMarketplace(config: MarketplaceWebConfig): WebMarketplace {
  const nameOf = (provider: string): string => providerName(config.providers, provider);
  return {
    ConnectionsCard: (props) => <BoundConnectionsCard config={config} {...props} />,
    useDisconnect: (tenantSlug, refresh) => useBoundDisconnect(config, tenantSlug, refresh),
    ProviderMark: ({ provider }) => <ProviderMark name={nameOf(provider)} />,
    providerName: nameOf,
    order: createWebOrder(config),
  };
}
