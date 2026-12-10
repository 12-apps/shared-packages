/**
 * A wallet charge the list refused BEFORE it reached the server (FUT-6543).
 *
 * `WalletRun` closes a sheet with `complete(false)` and shows the buyer the
 * wallet's "could not pay" copy in three places that get no answer from the
 * host's payments surface: the order asks another amount than the sheet
 * showed, the sheet's answer rejected, or the charge call itself threw (and
 * then whether the request reached the server is UNKNOWN: a connection cut
 * after the body was sent throws the same). None of them reaches an
 * uncaught-error funnel, so in production they were recorded nowhere. This
 * report is how a host hears of them — its error tracker — with the amounts
 * and the order's facts, and never the wallet's key or the buyer.
 */
import type { CheckoutOrder, CheckoutWalletType } from "../types";

/** Why a wallet charge was refused on the client. */
export type WalletRefusalReason =
  /** The order raised behind the sheet asks the provider for another amount than the sheet showed. */
  | "amount_mismatch"
  /** The sheet's answer rejected (a wallet error that is not the buyer closing it). */
  | "answer_rejected"
  /** The charge call threw instead of answering: whether it reached the server is unknown. */
  | "pay_threw";

/** One wallet refusal that never reached the server, as `CheckoutPaymentList.onWalletRefused` hears it. */
export interface WalletRefusalReport {
  reason: WalletRefusalReason;
  wallet: CheckoutWalletType;
  /** The cents the sheet showed the buyer. */
  sheetCents: number;
  /** The order the sheet's key was meant for: its id, method, status and amounts. */
  orderId: string;
  method: CheckoutOrder["method"];
  status: CheckoutOrder["status"];
  totalCents: number;
  /** What the order asks the provider for when a balance pays part of it; `null` when it answers none. */
  amountDueCents: number | null;
  /**
   * The thrown value's `name` and `message`, for `answer_rejected` and
   * `pay_threw` — the message cut to {@link MESSAGE_MAX} characters, with any
   * run of six or more digits and any token-shaped run of 24 or more
   * characters replaced, so an error that echoes the request (the key, a tax
   * id) does not carry it.
   */
  errorName?: string;
  errorMessage?: string;
}

/** The host's port, on `CheckoutPaymentList`. */
export interface PaymentListWalletInputs {
  /**
   * Called on every wallet refusal that never reaches the server (FUT-6543):
   * an amount the order does not ask, a sheet answer that rejected, a charge
   * call that threw. The buyer still reads the wallet's copy; this is so the
   * HOST can report it. Carries amounts and the order's facts — never the
   * wallet's key, the buyer or the tax id.
   */
  onWalletRefused?: (report: WalletRefusalReport) => void;
}

/** The report's order half. */
function orderFacts(order: CheckoutOrder, sheetCents: number) {
  return {
    sheetCents,
    orderId: order.orderId,
    method: order.method,
    status: order.status,
    totalCents: order.totalCents,
    amountDueCents: order.amountDueCents ?? null,
  };
}

/** The longest `errorMessage` a report carries. */
export const MESSAGE_MAX = 200;

/** A wallet key, a token, a tax id or a card number in a message, replaced. */
function redacted(message: string): string {
  return message
    .replace(/[A-Za-z0-9+/=_-]{24,}/g, "[redacted]")
    .replace(/\d[\d.\-/ ]{4,}\d/g, (run) => (run.replace(/\D/g, "").length >= 6 ? "[redacted]" : run))
    .slice(0, MESSAGE_MAX);
}

/** A field of a thrown object, when it is text. */
function textOf(value: unknown, keys: readonly string[]): string | null {
  if (typeof value !== "object" || value === null) return null;
  for (const key of keys) {
    const field = (value as Record<string, unknown>)[key];
    if (typeof field === "string" && field !== "") return field;
  }
  return null;
}

/**
 * A thrown value's name and message, whatever was thrown: an Error, a
 * DOMException, or a wallet SDK's plain object (Google Pay's
 * `{ statusCode, statusMessage }`). Anything else is named "non-error" and
 * carries no message: it is never stringified.
 */
function errorFacts(error: unknown): { errorName: string; errorMessage: string } {
  const name = textOf(error, ["name", "statusCode", "code"]);
  const message = textOf(error, ["message", "statusMessage"]);
  if (name === null && message === null) return { errorName: "non-error", errorMessage: "" };
  return { errorName: name ?? "Error", errorMessage: redacted(message ?? "") };
}

/** Build the report for `reason`; `error` only for the two that threw. */
export function walletRefusal(
  reason: WalletRefusalReason,
  input: { wallet: CheckoutWalletType; order: CheckoutOrder; sheetCents: number; error?: unknown },
): WalletRefusalReport {
  const thrown = reason === "amount_mismatch" ? {} : errorFacts(input.error);
  return { reason, wallet: input.wallet, ...orderFacts(input.order, input.sheetCents), ...thrown };
}

/** Hand the host its report; a throwing host callback never costs the buyer the refusal copy. */
export function reportWalletRefusal(port: PaymentListWalletInputs["onWalletRefused"], report: WalletRefusalReport): void {
  try {
    port?.(report);
  } catch {
    // The report is the host's; the buyer's answer must not depend on it.
  }
}
