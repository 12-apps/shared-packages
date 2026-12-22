/**
 * The config a web host hands `createWebMarketplace`: the adoption contract.
 *
 * A marketplace is config here, never a branch in the code: the rows are
 * `providers`, in their order, each with the name the screen shows. What only
 * the host has (its words, its HTTP routes, its toast, the panel its settings
 * cards sit in) is bound here once; nothing has a default.
 */
import type { ComponentType, ReactNode } from 'react';

import type { MarketplaceWebCopy } from './copy';
import type { MarketplaceOrderCopy } from './order-copy';

/** One marketplace the screens list: its provider id (`IFOOD`) and the name a person reads (`iFood`). */
export interface MarketplaceWebProvider {
  id: string;
  name: string;
}

/**
 * One connection, as the host's admin read answers it (never its secrets): the
 * fields the connections row reads. A host's own, wider row type fits.
 */
export interface MarketplaceConnectionView {
  provider: string;
  status: 'UNVERIFIED' | 'VERIFIED' | 'FAILED';
  /** The store's id on the marketplace; null while a linked connection's store is still to choose. */
  externalMerchantId: string | null;
  /** Whether a set of secrets is on file. */
  connected: boolean;
  /** ISO; the last event the marketplace sent. */
  lastEventAt: string | null;
  /** ISO; set once Desconectar archived it. */
  archivedAt: string | null;
  /** The store's own app, or linked through the software's. Absent reads as CREDENTIALS. */
  authMode?: 'CREDENTIALS' | 'LINKED';
}

/** Whether the host configured a marketplace: an unconfigured one is "Em breve" and cannot be connected. */
export interface MarketplaceProviderState {
  provider: string;
  configured: boolean;
}

/** What the screens ask of the host's HTTP surface. */
export interface MarketplaceWebApi {
  /** Archive (Desconectar) or unarchive (Desfazer) a store's connection; rejects when nothing changed. */
  archive: (tenantSlug: string, provider: string, operation: 'archive' | 'unarchive') => Promise<unknown>;
  /** The address the marketplace posts its events to, which the row copies. */
  webhookUrl: (tenantSlug: string, provider: string) => string;
}

/** A toast, as the screens raise it. `variant` `default` is a plain notice. */
export interface MarketplaceToast {
  message: string;
  variant: 'default' | 'success' | 'error';
  action?: { label: string; onClick: () => void };
  dataTestId?: string;
}

/**
 * The host's settings panel, with the card's title (and its help, when the host
 * has one) in its header, `lede` under the title, then `children`. The panel
 * names itself by `titleId`.
 */
export interface MarketplaceFrameProps {
  titleId: string;
  title: string;
  /** Under the title; null when there is none. */
  lede: ReactNode;
  dataTestId: string;
  children: ReactNode;
}

/** The test id of each part of the order block, so a host's own tests keep the ids they already read. */
export interface MarketplaceOrderTestIds {
  /** The alert: the marketplace never took the acceptance. */
  notice: string;
  /** The button that opens the marketplace, in the notice and in the step. */
  open: string;
  /** The cancel dialog's reason field. */
  reason: string;
  /** The box around the fact rows. */
  facts: string;
  note: string;
  cutlery: string;
  locator: string;
  handoverCode: string;
  pickupCode: string;
}

/** What the order block needs of the host beyond `useCopy`. */
export interface MarketplaceOrderConfig {
  /**
   * The order's words for a plain function, which has no component to hold a
   * hook: the bar's labels, a list row's stage, the payment line. Read on every
   * call. A host with one language returns its pack's `order`.
   */
  readCopy: () => MarketplaceOrderCopy;
  testIds: MarketplaceOrderTestIds;
}

export interface MarketplaceWebConfig {
  /** The marketplaces, one row each, in this order. */
  providers: readonly MarketplaceWebProvider[];
  /**
   * The words for the reader, read on every render: a hook, so the language can
   * follow the reader. A host with one language returns its pack.
   */
  useCopy: () => MarketplaceWebCopy;
  api: MarketplaceWebApi;
  /** The host's toast, as a hook: it returns the function that raises one. */
  useNotify: () => (toast: MarketplaceToast) => void;
  /** The host's settings panel every card sits in. */
  Frame: ComponentType<MarketplaceFrameProps>;
  /**
   * The host's error reporter. A failed archive or Desfazer is told to the
   * person as a toast AND handed here, so a failure the host did not expect
   * reaches its error tracking instead of ending in the toast.
   */
  reportError: (error: unknown) => void;
  /** The order screen's half: `web.order`. */
  order: MarketplaceOrderConfig;
}
