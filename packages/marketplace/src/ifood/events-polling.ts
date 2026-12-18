import { answered, outboundResultOf } from "../core/adapter";
import type { EventsPollResult, MarketplaceEventsPolling } from "../core/events-polling-port";
import { IFOOD_API, withIfoodToken } from "./outbound";

/**
 * iFood's events by polling (FUT-7392), beside the webhook: `GET
 * /events/v1.0/events:polling` with the app's token, the stores named in
 * `x-polling-merchants`. Measured on the real API, 2026-12-17, with the test
 * merchant:
 *
 * - no pending event: `204`, empty body;
 * - a merchant the app may not poll: `403` refusing the WHOLE call, naming it in
 *   `error.unauthorizedMerchants`;
 * - pending events: `200` with the list of the event objects the webhook
 *   delivers (`id`, `code`, `fullCode`, `orderId`, `merchantId`, …).
 *
 * At most 100 merchants a call ("até 100 merchants" in `x-polling-merchants`).
 *
 * `categories=ALL`: the poll filters by order category, and iFood validates it
 * (`FOOD` and `ALL` are taken, an unknown value is a 400, measured 2026-12-17),
 * so the unfiltered default is narrower than every category. ALL keeps the
 * events of every category the webhook brings, Shipping's included (FUT-7392
 * round 1, F3).
 */
export const IFOOD_EVENTS_POLL_URL = `${IFOOD_API}/events/v1.0/events:polling?categories=ALL`;

/** The merchants a 403 names, or null when it names none (a refusal of the app itself). */
function unauthorizedOf(body: string): string[] | null {
  try {
    const parsed = JSON.parse(body) as { error?: { unauthorizedMerchants?: unknown } } | null;
    const named = parsed?.error?.unauthorizedMerchants;
    if (!Array.isArray(named)) return null;
    const ids = named.filter((id): id is string => typeof id === "string" && id !== "");
    return ids.length > 0 ? ids : null;
  } catch {
    return null;
  }
}

/** A 200's events, or null when the body is not a list. */
function eventsOf(body: string): unknown[] | null {
  if (body.trim() === "") return [];
  try {
    const parsed: unknown = JSON.parse(body);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function pollIfood(ctx: Parameters<MarketplaceEventsPolling["poll"]>[0], merchantIds: readonly string[]): Promise<EventsPollResult> {
  let answer: EventsPollResult = { kind: "events", events: [] };
  const result = await answered(async () => {
    const response = await withIfoodToken(ctx, (token) =>
      ctx.http({
        method: "GET",
        url: IFOOD_EVENTS_POLL_URL,
        headers: { Authorization: `Bearer ${token}`, "x-polling-merchants": merchantIds.join(",") },
      }),
    );
    if (response === null) return { kind: "retry", reason: "iFood refused the token" };
    if ("kind" in response) return response;
    if (response.status === 403) {
      const named = unauthorizedOf(response.body);
      if (named) {
        answer = { kind: "unauthorized", merchantIds: named };
        return { kind: "accepted" };
      }
    }
    const outcome = outboundResultOf(response);
    if (outcome.kind !== "accepted") return outcome;
    const events = response.status === 204 ? [] : eventsOf(response.body);
    if (events === null) return { kind: "retry", reason: "iFood answered the poll with no list" };
    answer = { kind: "events", events };
    return outcome;
  });
  return result.kind === "accepted" ? answer : result;
}

export const IFOOD_EVENTS_POLLING: MarketplaceEventsPolling = {
  merchantsPerCall: 100,
  poll: pollIfood,
  eventId: (payload) => {
    const id = (payload as { id?: unknown } | null)?.id;
    return typeof id === "string" && id !== "" ? id : null;
  },
};
