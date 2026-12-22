import type { MarketplaceOrderCopy } from './order-copy';
import { marketplacePaidLabel } from './order-payment';
import type { MarketplaceFactsWire, MarketplaceRowCancel, OrderMarketplaceFacts, OrderMarketplaceWire } from './order-types';

/** The view's half off the wire: `null` on any other order and on an older server. */
export function marketplaceFacts(detail: OrderMarketplaceWire, copy: MarketplaceOrderCopy): OrderMarketplaceFacts {
  const marketplace = detail.marketplace ?? null;
  // Named by the marketplace's own facts; a server that sends none (an older one) gets the row as before.
  const paid = detail.method === 'MARKETPLACE' && marketplace !== null;
  return {
    marketplace,
    marketplacePaidLabel: paid ? marketplacePaidLabel(detail.marketplacePayment, marketplace.name, copy) : null,
    buyerPhoneLocalizer: detail.buyerPhoneLocalizer ?? null,
  };
}

/** The store's cancel waits on the marketplace. */
export function cancelWaits(facts: MarketplaceFactsWire | null | undefined): boolean {
  return facts?.cancellation === 'PENDING' || facts?.cancellation === 'REQUESTED';
}

/**
 * The cancel button's state while the store's cancel waits on the marketplace
 * (request first): disabled, so nobody asks twice, with its label rather than a
 * blank spinning pill.
 */
export function cancelBusy(
  detail: { marketplace?: MarketplaceFactsWire | null },
  writing: boolean,
  pressed: boolean,
): { busy: boolean; spins: boolean } {
  const waits = cancelWaits(detail.marketplace);
  return { busy: writing || waits, spins: pressed && !waits };
}

/** The order's action bar: the primary move, the cancel, and what the ⋮ holds. `M` is the host's own menu entry. */
export interface MarketplaceBarSplit<M> {
  lead: M | undefined;
  cancel: M | undefined;
  overflow: M[];
}

/**
 * The bar while the store's cancel waits on, or failed on, the marketplace:
 * the kitchen's next move is no longer the order's next step, so it leaves the
 * primary slot for the ⋮; a waiting cancel reads as such; and after a failure,
 * asking the marketplace again joins the ⋮ too, so the step's own two acts are
 * the screen's two.
 */
export function whileMarketplaceCancels<M extends { label: string }>(
  detail: { fulfillmentStatus: string; marketplace?: MarketplaceFactsWire | null },
  split: MarketplaceBarSplit<M>,
  copy: MarketplaceOrderCopy,
): MarketplaceBarSplit<M> {
  const facts = detail.marketplace;
  const waits = cancelWaits(facts);
  const asked = waits || facts?.cancellation === 'FAILED';
  if (!asked || detail.fulfillmentStatus === 'CANCELED') return split;
  const overflow = split.lead === undefined ? split.overflow : [split.lead, ...split.overflow];
  if (!waits) return { lead: undefined, cancel: undefined, overflow: split.cancel ? [...overflow, split.cancel] : overflow };
  const cancel = split.cancel ? { ...split.cancel, label: copy.cancelButtonBusy } : undefined;
  return { lead: undefined, cancel, overflow };
}

/** A list row's stage while the store's cancel is asked of the marketplace, else null. */
export function marketplaceCancelLabel(cancel: MarketplaceRowCancel | null | undefined, copy: MarketplaceOrderCopy): string | null {
  if (!cancel) return null;
  return cancel.state === 'WAITING' ? copy.listCancelling(cancel.name) : copy.listCancelFailed(cancel.name);
}

/** A list row's marketplace facts: the cancel's state, and the stage it reads in place of the kitchen's while asked. */
export function marketplaceRowFacts(
  cancel: MarketplaceRowCancel | null | undefined,
  copy: MarketplaceOrderCopy,
): { marketplaceCancel: MarketplaceRowCancel | null; fulfillmentLabel?: string } {
  const label = marketplaceCancelLabel(cancel, copy);
  return label === null ? { marketplaceCancel: null } : { marketplaceCancel: cancel ?? null, fulfillmentLabel: label };
}
