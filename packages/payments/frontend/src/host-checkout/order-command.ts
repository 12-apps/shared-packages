import type { BuyerField, CheckoutError, CheckoutOrder, CreateOrderResult } from "../components/checkout/types";

export const CHECKOUT_SESSION_REFUSED = "SESSION_REFUSED";

type CheckoutEnvelope = { data?: CheckoutOrder; error?: string; code?: string; field?: BuyerField | null } | null;
type CheckoutFailureCopy = { failed: string; network: string; staleSession: string; refusalCode?: string };
type CheckoutTransportOptions = Pick<RequestInit, "cache" | "credentials" | "referrerPolicy" | "signal">;

/** Send a checkout command while preserving the caller's session and referrer policy. */
export function postCheckoutJson(
  endpoint: string, body: object, options?: CheckoutTransportOptions, send: typeof fetch = fetch,
): Promise<Response> {
  return send(endpoint, { ...options, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

function refusal(answer: CheckoutEnvelope, status: number, copy: CheckoutFailureCopy): CheckoutError {
  if (status === 401) return { code: CHECKOUT_SESSION_REFUSED, message: copy.staleSession, field: null };
  return { code: answer?.code ?? copy.refusalCode ?? "UNKNOWN", message: answer?.error ?? copy.failed, field: answer?.field ?? null };
}

/** Submit a host's order command and return the common payment-list result. */
export async function postCheckoutOrder(
  endpoint: string, body: object, copy: CheckoutFailureCopy, options?: CheckoutTransportOptions,
): Promise<CreateOrderResult> {
  try {
    const response = await postCheckoutJson(endpoint, body, options);
    const answer = await response.json().catch(() => null) as CheckoutEnvelope;
    if (response.ok && answer?.data) return { ok: true, data: answer.data };
    return { ok: false, error: refusal(answer, response.status, copy) };
  } catch {
    return { ok: false, error: { code: "NETWORK", message: copy.network, field: null } };
  }
}
