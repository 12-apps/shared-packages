import type { JSX, ReactNode } from 'react';

import type { MarketplaceOrderCopy } from './order-copy';
import { BoundOrderFacts } from './order-fact-rows';
import { BoundOrderNotice, boundStepAction, BoundReasonSelect, type MarketplaceReasonSelectProps } from './order-notes';
import {
  cancelBusy,
  cancelWaits,
  marketplaceCancelLabel,
  marketplaceFacts,
  marketplaceRowFacts,
  whileMarketplaceCancels,
  type MarketplaceBarSplit,
} from './order-state';
import type { MarketplaceFactsWire, MarketplaceRowCancel, OrderMarketplaceFacts, OrderMarketplaceWire } from './order-types';
import type { MarketplaceWebConfig } from './web-config';

type Facts = MarketplaceFactsWire | null | undefined;

/** The order screen's half, bound to the host: `web.order`. */
export interface WebMarketplaceOrder {
  /** The order's words, for a component. */
  useCopy: () => MarketplaceOrderCopy;
  /** The alert of an order whose acceptance the marketplace never took; nothing on any other. */
  Notice: (props: { facts: Facts }) => JSX.Element | null;
  /** The order's note, cutlery, locator and pickup code, one row each; nothing when none is stated. */
  Facts: (props: { facts: Facts }) => JSX.Element | null;
  /** The cancel dialog's marketplace reasons. */
  ReasonSelect: (props: MarketplaceReasonSelectProps) => JSX.Element;
  /**
   * The next step's buttons after the marketplace did not take the store's
   * cancel. `kind` is the host's step: only `canceled` and
   * `cancelOnMarketplace` have any, and `cancelHere` (the host's own button)
   * joins the second.
   */
  stepAction: (facts: Facts, kind: string, cancelHere?: ReactNode) => JSX.Element | undefined;
  /** The view's half of the host's order detail, off its wire. */
  facts: (detail: OrderMarketplaceWire) => OrderMarketplaceFacts;
  /** Whether the store's cancel waits on the marketplace: nothing is cancelled or refunded yet. */
  cancelWaits: (facts: Facts) => boolean;
  cancelBusy: (detail: { marketplace?: MarketplaceFactsWire | null }, writing: boolean, pressed: boolean) => { busy: boolean; spins: boolean };
  /** The order's action bar while the store's cancel is asked; the same `split` on any other order. */
  whileCancels: <M extends { label: string }>(
    detail: { fulfillmentStatus: string; marketplace?: MarketplaceFactsWire | null },
    split: MarketplaceBarSplit<M>,
  ) => MarketplaceBarSplit<M>;
  /** A list row's stage while the store's cancel is asked, else null. */
  cancelLabel: (cancel: MarketplaceRowCancel | null | undefined) => string | null;
  /** A list row's marketplace facts, spread into the host's row. */
  rowFacts: (cancel: MarketplaceRowCancel | null | undefined) => { marketplaceCancel: MarketplaceRowCancel | null; fulfillmentLabel?: string };
}

export function createWebOrder(config: MarketplaceWebConfig): WebMarketplaceOrder {
  const { readCopy } = config.order;
  return {
    useCopy: () => config.useCopy().order,
    Notice: ({ facts }) => <BoundOrderNotice config={config} facts={facts} />,
    Facts: ({ facts }) => <BoundOrderFacts config={config} facts={facts} />,
    ReasonSelect: (props) => <BoundReasonSelect config={config} {...props} />,
    stepAction: (facts, kind, cancelHere) => boundStepAction(config, facts, kind, cancelHere),
    facts: (detail) => marketplaceFacts(detail, readCopy()),
    cancelWaits,
    cancelBusy,
    whileCancels: (detail, split) => whileMarketplaceCancels(detail, split, readCopy()),
    cancelLabel: (cancel) => marketplaceCancelLabel(cancel, readCopy()),
    rowFacts: (cancel) => marketplaceRowFacts(cancel, readCopy()),
  };
}
