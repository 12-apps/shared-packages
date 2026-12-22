/** The payment methods a marketplace states that the paid line has a word for. */
export type MarketplaceTender = 'CASH' | 'CREDIT' | 'DEBIT' | 'PIX' | 'MEAL_VOUCHER' | 'FOOD_VOUCHER';

/** The labels of the order's fact rows. */
export interface MarketplaceFactRowsCopy {
  /** Heads the buyer's note. */
  note: string;
  cutlery: (needed: boolean) => string;
  locator: (code: string) => string;
  /** The code the marketplace's own courier collects the order by. */
  handoverCode: (code: string) => string;
  pickupCode: (code: string) => string;
}

/** What an order screen says about a marketplace order; the marketplace is an argument, never typed into a sentence. */
export interface MarketplaceOrderCopy {
  /** The label of the marketplace's own reasons, in the cancel dialog. */
  reason: (marketplace: string) => string;
  /** What a cancel does on a marketplace order (request first): asked, final only on its confirmation. */
  asksMarketplace: (marketplace: string) => string;
  /** The marketplace never took the acceptance, and what to do. */
  notConfirmed: (marketplace: string) => string;
  /** The name of the store's own cancel reason that maps to the marketplace's item-unavailable one. */
  itemMissingReason: string;
  openIn: (marketplace: string) => string;
  /** The payment's state while the cancel waits. */
  cancelPending: (marketplace: string) => string;
  /** A list row's stage while the store's cancel is asked, then after it failed. */
  listCancelling: (marketplace: string) => string;
  listCancelFailed: (marketplace: string) => string;
  /** The cancel button's label while the request waits. */
  cancelButtonBusy: string;
  /** Cancelling here without the marketplace: the button, the dialog's title and sentence, and its warning. */
  onlyHere: string;
  onlyHereTitle: string;
  onlyHereSentence: (marketplace: string) => string;
  onlyHereWarning: (marketplace: string, code: string | null) => string;
  /** The confirmation popup's sentence for it: the dialog already gave the warning, so it is said once. */
  onlyHerePin: (marketplace: string) => string;
  /** Under a mapped line, what the marketplace called it. */
  soldAs: (marketplace: string, name: string) => string;
  /** The payment line's first part: where the buyer paid. */
  paidOn: (marketplace: string) => string;
  tenders: Readonly<Record<MarketplaceTender, string>>;
  facts: MarketplaceFactRowsCopy;
}
