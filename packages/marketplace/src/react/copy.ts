/**
 * Every sentence the marketplace web half renders: REQUIRED config, never a
 * default, so a host that forgot its words fails to compile instead of
 * shipping somebody else's language. `./pt-BR` and `./en-US` are the two
 * packs; `MARKETPLACE_WEB_COPY` (`./locales`) holds both, keyed by tag.
 */

import type { MarketplaceOrderCopy } from './order-copy';

/** A moment, worded by {@link MarketplaceWebCopy.when}: today, yesterday or another day, and its time. */
export interface MarketplaceMoment {
  day: 'today' | 'yesterday' | 'other';
  /** `12:41`, formatted in {@link MarketplaceWebCopy.dateLocale}. */
  time: string;
  /** `10/11`, formatted in {@link MarketplaceWebCopy.dateLocale}. */
  date: string;
}

/** The connections row: one marketplace a row, its state, and its ⋮. */
export interface MarketplaceConnectionsCopy {
  title: string;
  /** Under the title while no marketplace is live: the one next step. */
  noneConnected: string;
  connected: string;
  notConnected: string;
  /** A marketplace this host has not configured yet. */
  soon: string;
  connect: string;
  /** The live row's sub line: the store id and the last event the marketplace sent, either one absent. */
  meta: (merchant: string | null, lastEvent: string | null) => string;
  /** The text action that copies the row's integration (webhook) address. */
  copyWebhook: string;
  /** What the host says once the address is on the clipboard (its toast). */
  copied: string;
  /** The ⋮'s accessible name. */
  menuOf: (name: string) => string;
  edit: string;
  reconnect: string;
  /** A connection linked through the software's app whose marketplace store is still to choose. */
  awaitsMerchant: (name: string) => string;
  chooseMerchant: string;
  /** The marketplace refused this live connection's credentials; `action` is the ⋮ entry that fixes it. */
  credentialsRefused: (name: string, action: string) => string;
  disconnect: string;
  /** Desconectar's toast. */
  disconnected: (name: string) => string;
  undo: string;
  /** A Desconectar or a Desfazer that failed: nothing changed. */
  failed: string;
  /** Under the list while a marketplace is live: who may connect and disconnect. */
  permission: string;
}

export interface MarketplaceWebCopy {
  connections: MarketplaceConnectionsCopy;
  /** A marketplace order on the order screen: its notice, its cancel, its payment line and its fact rows. */
  order: MarketplaceOrderCopy;
  /** When: "hoje, 12:41", "ontem, 21:12", "10/11, 19:55". */
  when: (moment: MarketplaceMoment) => string;
  /** The BCP 47 tag {@link MarketplaceMoment}'s time and date are formatted in. */
  dateLocale: string;
}
