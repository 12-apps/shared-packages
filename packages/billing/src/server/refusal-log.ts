/**
 * How a provider's worded refusal is logged (FUT-6076): the unexpected reach
 * the reporter, a declined card stays in the local log.
 */
import type { ProviderRequestError } from "@12-apps/payments-backend";

import type { PurchaseLog } from "./purchase-ports";

/** The billing surface's logger: the purchase log plus `info`, for outcomes kept out of the reporter. */
export interface BillingLog extends PurchaseLog {
  info(message: string): void;
}

/**
 * One line per worded refusal, so the provider's reason survives the friendly
 * sentence (FUT-6076). What it carries is the provider's own account — its
 * name, the HTTP status, its code and its message — never the request: the
 * card travels encrypted in the body, and `ProviderRequestError.options.request`
 * and `body` are deliberately left out.
 *
 * Only the UNEXPECTED reach the reporter, at `error`: a provider a retry may
 * reach, credentials or an endpoint it refused (401, 403, 404), a session it
 * could not equip, or a refusal with no HTTP status. A card the provider
 * declined on its merits (any other 4xx while saving it) is an ordinary
 * outcome the owner can act on, so it logs at `info`: kept in the local log,
 * never paged for.
 */
export function reportRefusal(
  logger: BillingLog | undefined,
  operation: VaultOperation,
  error: ProviderRequestError,
): void {
  const { httpStatus, providerCode, retriable } = error.options;
  const facts = [
    `provider=${error.provider}`,
    `status=${httpStatus ?? "none"}`,
    `code=${providerCode ?? "none"}`,
    `retriable=${retriable === true}`,
  ].join(" ");
  const line = `card ${operation} refused by the provider: ${facts}: ${error.message}`;
  if (isCardDecline(operation, error)) logger?.info(line);
  else logger?.error(line);
}

/** The provider judged the card itself: a non-retriable 4xx while saving it, short of an auth or routing refusal. */
function isCardDecline(
  operation: VaultOperation,
  error: ProviderRequestError,
): boolean {
  const { httpStatus, retriable } = error.options;
  if (operation !== "complete" || retriable || httpStatus === undefined)
    return false;
  return (
    httpStatus >= 400 && httpStatus < 500 && !UNEXPECTED_4XX.has(httpStatus)
  );
}

/** Our credentials or our route, not the card: always unexpected. */
const UNEXPECTED_4XX: ReadonlySet<number> = new Set([401, 403, 404]);

export type VaultOperation = "session" | "complete";
