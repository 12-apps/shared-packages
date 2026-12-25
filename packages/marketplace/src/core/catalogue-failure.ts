import type { OutboundResult } from "./adapter";
import type { CatalogueFailure, CataloguePublishResult } from "./catalogue-port";
import type { CatalogueFailureCode } from "./catalogue-store";

/** One failure, as the row keeps it: a code, and the marketplace's own words only for a refusal. */
export interface Failure {
  code: CatalogueFailureCode;
  reason: string | null;
}

/** A final answer as the row keeps it: the refusal with its words, TIMEOUT for a write never confirmed, or UNAVAILABLE. */
export function failureOf(result: CatalogueFailure): Failure {
  if (result.kind === "retry") return { code: isUnconfirmed(result) ? "TIMEOUT" : "UNAVAILABLE", reason: null };
  return { code: "REFUSED", reason: result.message === "" ? null : result.message };
}

/** The marketplace took the write, and its own read does not show it yet. */
export const isUnconfirmed = (result: CataloguePublishResult | OutboundResult): boolean =>
  result.kind === "retry" && "unconfirmed" in result && result.unconfirmed === true;
