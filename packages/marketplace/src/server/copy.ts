import type { BulkProblemCode } from "../core/bulk";
import type { DecisionProblemCode } from "../core/cancellation";
import type { LinkRefusalCode } from "../core/linking";
import type { StoreMerchantUnavailableCode, StorePauseProblemCode } from "../core/merchant";
import type { OpeningHoursFailureCode } from "../core/opening-hours";

/**
 * Every problem code a route words from `problems`, decisions and bulk writes
 * alike. MERCHANT_TAKEN is worded by `link.problems` instead (FUT-5613), so a
 * host's own pack written against 1.x still compiles.
 */
export type MarketplaceProblemCode = DecisionProblemCode | Exclude<BulkProblemCode, "MERCHANT_TAKEN">;

/**
 * Every sentence the marketplace routes answer with. Required, no defaults
 * (the copy-port doctrine): two packs sit beside it (`./pt-BR`, `./en-US`),
 * and a host passes one by hand, or its own — English for the MCP, by the
 * agent-text rule.
 *
 * The webhook answers a marketplace's server, not a person, so its bodies are
 * machine codes and need no copy.
 */
export interface MarketplaceServerCopy {
  /** A body, query or path parameter that does not parse. */
  invalidInput: string;
  /** A write refused as a whole: nothing was saved. */
  nothingSaved: string;
  /** A decision on an order no longer on the clock (409). */
  orderNoLongerPending: string;
  /** One sentence per problem code, for each `problems[].message`. */
  problems: Readonly<Record<MarketplaceProblemCode, string>>;
  /**
   * OPTIONAL in the type, so a host's own pack written against 1.x still
   * compiles: the sentences of the linking routes (FUT-5613). Absent, those
   * routes answer the machine code as `error`. Both shipped packs carry it.
   */
  link?: MarketplaceLinkCopy;
  /**
   * OPTIONAL in the type, like `link`: the sentences of the store-card routes
   * (FUT-7393). Absent, those routes answer the machine code as `error`.
   * Both shipped packs carry it.
   */
  pauses?: MarketplacePausesCopy;
  /** What the opening-hours routes say (FUT-7394). OPTIONAL for a host's own pack; both shipped packs carry it. */
  openingHours?: MarketplaceOpeningHoursCopy;
}

/** What the opening-hours routes say. */
export interface MarketplaceOpeningHoursCopy {
  /** Why the week cannot be read from this marketplace. */
  unavailable: Readonly<Record<StoreMerchantUnavailableCode, string>>;
  /** The marketplace refused the app access to the store (403). */
  forbidden: string;
  /** The marketplace refused the read otherwise. */
  refused: string;
  /** The marketplace did not answer (a timeout, a 5xx, a rate limit). */
  tryAgain: string;
  /** One sentence per reason a send is recorded FAILED, for a host that words the record. */
  failures: Readonly<Record<OpeningHoursFailureCode, string>>;
}

/** What the store-card routes say. */
export interface MarketplacePausesCopy {
  /** One sentence per row problem of the write. */
  problems: Readonly<Record<StorePauseProblemCode, string>>;
  /** Why there is no store card for this marketplace. */
  unavailable: Readonly<Record<StoreMerchantUnavailableCode, string>>;
  /** The marketplace refused the app access to the store (403: no Merchant module). */
  forbidden: string;
  /** The marketplace refused the request otherwise. */
  refused: string;
  /** The marketplace will not remove a pause in about the first minute after it was created. */
  tooRecent: string;
  /** The marketplace did not answer (a timeout, a 5xx, a rate limit). */
  tryAgain: string;
}

/** What the linking routes say: one sentence per refusal, and one for "try again". */
export interface MarketplaceLinkCopy {
  problems: Readonly<Record<LinkRefusalCode, string>>;
  /** The marketplace did not answer (a timeout, a 5xx, a rate limit). */
  tryAgain: string;
}
