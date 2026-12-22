import type { MarketplaceConnectionView, MarketplaceWebProvider } from './web-config';
import type { MarketplaceMoment } from './copy';

/**
 * A live connection: on file, not archived, and (when linked through the
 * software's app) with its marketplace store chosen. A linked row with no store
 * receives no order: it {@link awaitsMerchant}, never "Conectado".
 */
export function isLive(connection: MarketplaceConnectionView | undefined): connection is MarketplaceConnectionView {
  return connection !== undefined && connection.archivedAt === null && connection.connected && !awaitsMerchant(connection);
}

/** Linked through the software's app, not archived, and its marketplace store still to choose. */
export function awaitsMerchant(connection: MarketplaceConnectionView | undefined): boolean {
  return (
    connection !== undefined &&
    connection.archivedAt === null &&
    connection.authMode === 'LINKED' &&
    connection.externalMerchantId === null
  );
}

/** The marketplace refused this live connection's credentials (status FAILED): never "Conectado". */
export function credentialsRefused(connection: MarketplaceConnectionView | undefined): boolean {
  return isLive(connection) && connection.status === 'FAILED';
}

/** The name a person reads for a provider id; the id itself for one the config does not list. */
export function providerName(providers: readonly MarketplaceWebProvider[], provider: string): string {
  return providers.find((entry) => entry.id === provider)?.name ?? provider;
}

/** A moment to word: today, yesterday or another day, with its time and date in `locale`. */
export function seenDay(iso: string, locale: string, now: Date = new Date()): MarketplaceMoment {
  const when = new Date(iso);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const day = when.toDateString() === now.toDateString() ? 'today' : when.toDateString() === yesterday.toDateString() ? 'yesterday' : 'other';
  return {
    day,
    time: when.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
    date: when.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' }),
  };
}
