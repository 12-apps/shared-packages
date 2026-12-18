import type { AdapterCallContext } from "./adapter";
import type { LinkResult } from "./linking-port";

/**
 * The adapter port's OPTIONAL merchant capability (FUT-7393): the store as
 * the marketplace sees it (its details, whether it takes orders now, and why
 * not) and the closures a person sets BY HAND on it (iFood's interruptions).
 *
 * The store's automatic pause (`./pause-port.ts`) is another path over the
 * same closures. This capability reads them all; the engine marks which ones
 * the automatic pause holds and never lets a person remove those.
 *
 * Declared beside the adapter rather than in `MarketplaceAdapter`, so an
 * adapter offers it with {@link MarketplaceMerchantAdapter}.
 */

/** The store on the marketplace, for a person to recognise it. */
export interface MerchantDetails {
  id: string;
  name: string | null;
  /** One line of its address; null when the marketplace states none. */
  address: string | null;
}

/** Whether the store takes orders on the marketplace now, and the marketplace's words for why. */
export interface MerchantStatus {
  available: boolean;
  /** The marketplace's own state code (iFood: OK, WARNING, CLOSED, ERROR). */
  state: string;
  /** The marketplace's headline ("Loja aberta"); null when it gives none. */
  title: string | null;
  /** The first check that is not OK, in the marketplace's words; null when every one is. */
  reason: string | null;
}

/** One closure on the marketplace: its own id, a description, and its window. */
export interface MerchantInterruption {
  id: string;
  description: string | null;
  start: Date | null;
  end: Date | null;
}

/** What a person asks to close the store for. */
export interface MerchantInterruptionInput {
  /** A fresh id of our own, sent where the marketplace takes one; the answer's id is the one that counts. */
  key: string;
  description: string;
  start: Date;
  end: Date;
}

/** The adapter's half: the wire format of each call, and nothing else. */
export interface MarketplaceMerchantApi {
  details(ctx: AdapterCallContext, merchantId: string): Promise<LinkResult<MerchantDetails>>;
  status(ctx: AdapterCallContext, merchantId: string): Promise<LinkResult<MerchantStatus>>;
  interruptions(ctx: AdapterCallContext, merchantId: string): Promise<LinkResult<MerchantInterruption[]>>;
  interrupt(ctx: AdapterCallContext, merchantId: string, input: MerchantInterruptionInput): Promise<LinkResult<MerchantInterruption>>;
  /**
   * Delete one closure. One already gone is `removed`. One the marketplace
   * will not delete YET (iFood: within about a minute of its creation) is
   * `tooRecent`, which the engine words as its own problem, never as a
   * generic failure.
   */
  removeInterruption(ctx: AdapterCallContext, merchantId: string, interruptionId: string): Promise<LinkResult<RemovalOutcome>>;
}

/** How a removal the marketplace answered ended. */
export type RemovalOutcome = "removed" | "tooRecent";

/** An adapter that offers the merchant capability. */
export interface MarketplaceMerchantAdapter {
  /**
   * OPTIONAL. The store's details, status and closures set by hand (FUT-7393).
   * Absent: none of them can be read or set through an API, and the host says so.
   */
  readonly merchant?: MarketplaceMerchantApi;
}
