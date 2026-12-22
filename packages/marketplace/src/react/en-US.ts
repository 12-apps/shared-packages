import type { MarketplaceWebCopy } from './copy';

/** The en-US pack: the sentences the connections row and the order's marketplace facts rendered in their first host, word for word. */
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
  order: {
    reason: (marketplace) => `Reason on ${marketplace}`,
    asksMarketplace: (marketplace) => `We ask ${marketplace} to cancel it. The order is cancelled only when ${marketplace} confirms.`,
    notConfirmed: (marketplace) => `${marketplace} did not receive the acceptance. Accept it in the ${marketplace} app.`,
    // The seeded reason's own name: the defaults are written in pt-BR for every store.
    itemMissingReason: 'Item em falta',
    openIn: (marketplace) => `Open on ${marketplace}`,
    cancelPending: (marketplace) => `Cancellation pending on ${marketplace}`,
    listCancelling: (marketplace) => `Cancelling on ${marketplace}…`,
    listCancelFailed: (marketplace) => `Cancel on ${marketplace}`,
    soldAs: (marketplace, name) => `On ${marketplace}: ${name}`,
    cancelButtonBusy: 'Cancelling…',
    onlyHere: 'Cancel here only',
    onlyHereTitle: 'Cancel here only?',
    onlyHerePin: (marketplace) => `The order is cancelled here only; nothing is asked of ${marketplace}.`,
    onlyHereSentence: (marketplace) => `The order becomes Cancelled here and its items go back to inventory. Nothing is asked of ${marketplace}.`,
    onlyHereWarning: (marketplace, code) =>
      `${marketplace} is not told: it may still charge the customer and send the order. If you can, cancel ${code === null ? 'it' : `order ${code}`} in the ${marketplace} app too.`,
    paidOn: (marketplace) => `Paid on ${marketplace}`,
    tenders: {
      CASH: 'Cash',
      CREDIT: 'Credit card',
      DEBIT: 'Debit card',
      PIX: 'Pix',
      MEAL_VOUCHER: 'Meal voucher card',
      FOOD_VOUCHER: 'Food voucher card',
    },
    facts: {
      note: "Customer's note",
      cutlery: (needed) => (needed ? 'Cutlery: send' : 'Cutlery: do not send'),
      locator: (code) => `Locator: ${code}`,
      handoverCode: (code) => `Collection code: ${code}`,
      pickupCode: (code) => `Pickup code: ${code}`,
    },
  },
  when: ({ day, time, date }) => (day === 'today' ? `today, ${time}` : day === 'yesterday' ? `yesterday, ${time}` : `${date}, ${time}`),
  // The first host formatted every reader's time and date day-first, 24 h; kept, so moving it changes nothing.
  dateLocale: 'pt-BR',
};
