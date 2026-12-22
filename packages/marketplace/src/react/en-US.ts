import type { MarketplaceWebCopy } from './copy';

/** The en-US pack: the sentences the connections row rendered in its first host, word for word. */
export const EN_US_MARKETPLACE_WEB_COPY: MarketplaceWebCopy = {
  connections: {
    title: 'Connections',
    noneConnected: 'Choose a delivery app to start receiving its orders.',
    connected: 'Connected',
    notConnected: 'Not connected',
    soon: 'Coming soon',
    connect: 'Connect',
    meta: (merchant, lastEvent) =>
      [merchant === null ? null : `Store ${merchant.slice(0, 8)}`, lastEvent === null ? null : `last update received ${lastEvent}`]
        .filter((part): part is string => part !== null)
        .join(' · '),
    copyWebhook: 'copy webhook',
    copied: 'Webhook address copied.',
    menuOf: (name) => `More actions for ${name}`,
    edit: 'Edit connection',
    reconnect: 'Reconnect',
    awaitsMerchant: (name) => `The ${name} store is still to be chosen`,
    chooseMerchant: 'Choose the store',
    credentialsRefused: (name, action) =>
      `${name} refused this connection's credentials, so its orders are not coming in. Fix it in ⋮ › ${action}.`,
    disconnect: 'Disconnect',
    disconnected: (name) => `${name} disconnected. Its orders stop arriving.`,
    undo: 'Undo',
    failed: 'Could not change the connection. Nothing changed: try again.',
    permission: 'Connecting and disconnecting need the manage-marketplaces permission.',
  },
  when: ({ day, time, date }) => (day === 'today' ? `today, ${time}` : day === 'yesterday' ? `yesterday, ${time}` : `${date}, ${time}`),
  // The first host formatted every reader's time and date day-first, 24 h; kept, so moving it changes nothing.
  dateLocale: 'pt-BR',
};
