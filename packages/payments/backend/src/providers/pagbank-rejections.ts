import {
  isAccountAccessError,
  providerRejectionReasons,
  rejectionReasonsOfBody,
  type ProviderRejectionReason,
} from '../core/error-readers';
import { ProviderRequestError } from '../core/errors';
import type { RefundRefusal } from '../core/refund-retry';

/**
 * WHICH buyer field PagBank refused, read from its own error vocabulary
 * (FUT-764).
 *
 * The pipeline must never branch on a vendor's error strings — that is stated
 * in `checkout/refusal.ts` and it is why `mapProviderError` is a host callback.
 * But the vocabulary itself is not the host's either: `40002`,
 * `customer.email`, `tax_id` and `customer.name` are PagBank's, identical for
 * every deployment, and they belong beside the adapter that produces them. The
 * first adopting host carried the whole table, so its checkout branched on
 * another company's error codes.
 *
 * What this returns is a REASON, never a sentence and never a field name: which
 * of its own inputs a host calls `taxId` (`cpf`, `documento`, `tax_id`) and
 * what it tells a buyer are both the host's, and neither travels.
 *
 * `null` means "PagBank did not say anything this maps to" — the caller falls
 * through to the walk's own outcome rather than inventing one.
 */
export type PagBankRejection =
  /**
   * 401/403: the store's credentials are missing or invalid. A configuration
   * problem the buyer cannot fix, so a host should steer them to paying another
   * way rather than suggesting they check their own details.
   */
  | 'ACCOUNT_ACCESS'
  /**
   * The buyer's e-mail equals the PagBank merchant account's, which the API
   * forbids. Reached almost exclusively by an owner testing their own store.
   */
  | 'EMAIL_EQUALS_MERCHANT'
  | 'INVALID_TAX_ID'
  | 'INVALID_NAME';

export function classifyPagBankRejection(error: unknown): PagBankRejection | null {
  if (isAccountAccessError(error)) return 'ACCOUNT_ACCESS';

  // Read from the STRUCTURED reasons rather than regexed out of the message:
  // the adapter caps a message at 300 characters, so a payload running past it
  // silently matched nothing.
  return rejectionOfReasons(providerRejectionReasons(error));
}

/**
 * The same reading over a recorded error PAYLOAD (FUT-4322): the evidence keeps
 * each call's body, while the error a failover walk throws wraps the provider's
 * and loses it. One predicate, two ways in.
 */
export function classifyPagBankRejectionBody(body: unknown): PagBankRejection | null {
  return rejectionOfReasons(rejectionReasonsOfBody(body));
}

function rejectionOfReasons(reasons: readonly ProviderRejectionReason[]): PagBankRejection | null {
  for (const reason of reasons) {
    const parameter = reason.parameterName ?? '';
    if (reason.code === '40002' && parameter === 'customer.email') return 'EMAIL_EQUALS_MERCHANT';
    if (parameter.includes('tax_id')) return 'INVALID_TAX_ID';
    if (parameter.includes('customer.name')) return 'INVALID_NAME';
  }
  return null;
}

/**
 * PagBank's other "not yet" (FUT-5964): an HTTP 500 whose entry carries
 * `message: unable_refund` and "We cannot refund this transaction at this
 * time, please try again later." It states the refund did NOT happen, so it is
 * safe to send again, unlike a bare 5xx.
 */
const UNABLE_REFUND = 'unable_refund';

/** The machine `message` PagBank puts in each `error_messages` entry. */
function entryMessages(body: unknown): string[] {
  const entries = typeof body === 'object' && body !== null ? (body as { error_messages?: unknown }).error_messages : undefined;
  if (!Array.isArray(entries)) return [];
  return entries.flatMap((entry) => {
    const message = typeof entry === 'object' && entry !== null ? (entry as { message?: unknown }).message : undefined;
    return typeof message === 'string' ? [message] : [];
  });
}

/**
 * What PagBank's refusal of a REFUND means (FUT-4360): `NOT_YET` for
 * `40008 refund_temporarily_unavailable` ("Transaction is not found", answered
 * to a cancel sent while the charge is still settling) and for a 500
 * `unable_refund` (FUT-5964), `REFUSED` for any other
 * answer of PagBank's that waiting cannot change, `UNKNOWN` for everything
 * else — a 5xx, a timeout, a transport error — where the refund may even have
 * happened. Read from the STRUCTURED reasons and the HTTP status, never from
 * the message.
 */
export function classifyPagBankRefundRefusal(error: unknown): RefundRefusal {
  if (!(error instanceof ProviderRequestError)) return 'UNKNOWN';
  if (providerRejectionReasons(error).some((reason) => reason.code === '40008')) return 'NOT_YET';
  if (entryMessages(error.options.body).includes(UNABLE_REFUND)) return 'NOT_YET';
  const status = error.options.httpStatus;
  // 408 and 429 are the provider saying "later", not "no".
  return status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 429 ? 'REFUSED' : 'UNKNOWN';
}

const CARD_FIELD = /^charges\[\d+\]\.payment_method\.card\.(.+)$/;
/** Card fields whose 40002 always means "the buyer's card data is wrong". */
const CARD_DATA_FIELDS = new Set(['number', 'exp_month', 'exp_year', 'security_code', 'holder.name']);
/** The `error` PagBank adds to `card.encrypted` / `card.id` when the CARD is the problem. */
const CARD_DATA_ERRORS: Record<string, readonly string[]> = {
  encrypted: ['INVALID_ENCRYPTED_DATA', 'BRAND_NOT_FOUND'],
  id: ['INVALID_CARD_ID'],
};

/** The sub-code PagBank puts in an `error_messages` entry's `error`, per entry. */
function entryErrors(body: unknown): (string | undefined)[] {
  const entries = typeof body === 'object' && body !== null ? (body as { error_messages?: unknown }).error_messages : undefined;
  if (!Array.isArray(entries)) return [];
  return entries.map((entry) => {
    const sub = typeof entry === 'object' && entry !== null ? (entry as { error?: unknown }).error : undefined;
    return typeof sub === 'string' ? sub : undefined;
  });
}

/**
 * Whether PagBank refused the CARD DATA the buyer typed (FUT-6219): a 400/422
 * `40002` whose `parameter_name` is one of the card's own fields. That is a
 * card refusal the buyer reads beside the card, not a request our side
 * malformed, so the walk must stop on it instead of redirecting the buyer to
 * a hosted page (ADR 0447). Every other 4xx, and a `40002` that names no
 * field (store configuration), is left to the walk exactly as before.
 * `ENCRYPTED CARD ALREADY USED`, wallet and 3DS refusals are our own retry or
 * session, so they stay out. Read structurally, never from the message.
 */
export function isPagBankCardDataRefusal(error: unknown): boolean {
  if (!(error instanceof ProviderRequestError)) return false;
  const status = error.options.httpStatus;
  if (status !== 400 && status !== 422) return false;
  const sub = entryErrors(error.options.body);
  return rejectionReasonsOfBody(error.options.body).some((reason, index) => {
    const field = CARD_FIELD.exec(reason.parameterName ?? '')?.[1];
    if (reason.code !== '40002' || field === undefined) return false;
    if (CARD_DATA_FIELDS.has(field)) return true;
    return CARD_DATA_ERRORS[field]?.includes(sub[index] ?? '') ?? false;
  });
}
