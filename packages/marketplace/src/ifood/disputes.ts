import { answered, outboundResultOf, type AdapterCallContext } from "../core/adapter";
import type {
  DisputeAlternative,
  DisputeAnswer,
  DisputeAnswerResult,
  DisputeFailureCode,
  DisputeItem,
  DisputeOutcome,
  DisputeReason,
  MarketplaceDisputeApi,
  NormalizedDisputeEvent,
} from "../core/dispute-port";
import { asString, firstDate, firstString, pick } from "../core/payload-read";
import { IFOOD_API, withIfoodToken } from "./outbound";

/**
 * iFood's Negotiation Platform ("Plataforma de Negociação", handshake
 * disputes; FUT-6099): the events that open and close a dispute, and the
 * three answers.
 *
 * ESTIMATED, every name in this file. iFood's developer portal answers 403
 * behind Cloudflare to our reader (2026-12-02, curl and WebFetch), so the
 * shapes below are the ones four independent public write-ups of iFood's
 * handshake guide agree on, not read off iFood's page. They sit in this one
 * file so the homologation run corrects one place:
 * - `HANDSHAKE_DISPUTE` (HSD) opens, `HANDSHAKE_SETTLEMENT` (HSS) closes, each
 *   naming the order (`orderId`) and carrying the dispute in `metadata`;
 * - money is `{ value, currency }` with `value` in CENTS (a string or a number);
 * - `POST /order/v1.0/disputes/{disputeId}/accept` and `/reject` (`{ reason }`);
 * - the proposal: `POST …/disputes/{disputeId}/alternatives/{alternativeId}` with
 *   `{ type, metadata }` (the sources disagree; the other reading is
 *   `POST …/alternative` with the type in the body: ADOPTING §15.3, U1);
 * - whether accept takes a reason (U2): sent only when iFood lists accept
 *   reasons for the dispute, the first of them.
 */

const DISPUTE_OPENED = new Set(["HSD", "HANDSHAKE_DISPUTE"]);
const DISPUTE_SETTLED = new Set(["HSS", "HANDSHAKE_SETTLEMENT"]);
const OUTCOMES: ReadonlySet<string> = new Set<DisputeOutcome>(["ACCEPTED", "REJECTED", "EXPIRED", "ALTERNATIVE_REPLIED"]);

/** `{ value }` in cents (a string or a number), or a bare value; null when not a whole number. */
function centsOf(money: unknown): number | null {
  const raw = typeof money === "object" && money !== null ? pick(money, "value") : money;
  const numeric = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
  return typeof numeric === "number" && Number.isInteger(numeric) && numeric >= 0 ? numeric : null;
}

function listOf(source: unknown, key: string): unknown[] {
  const value = pick(source, key);
  return Array.isArray(value) ? value : [];
}

/** A reason as iFood lists it: a bare code, or `{ code | reason, description }`. */
function readReason(entry: unknown): DisputeReason[] {
  if (typeof entry === "string") return entry ? [{ code: entry, description: entry }] : [];
  const code = firstString(entry, [["code"], ["reason"], ["id"]]);
  if (!code) return [];
  return [{ code, description: firstString(entry, [["description"], ["label"], ["name"]]) ?? code }];
}

function readItem(entry: unknown): DisputeItem[] {
  const name = firstString(entry, [["name"], ["description"]]);
  if (!name) return [];
  const quantity = Number(pick(entry, "quantity") ?? 1);
  return [
    {
      name,
      quantity: Number.isFinite(quantity) && quantity > 0 ? Math.round(quantity) : 1,
      amountCents: centsOf(pick(entry, "amount")) ?? centsOf(pick(entry, "totalPrice")),
    },
  ];
}

const ALTERNATIVE_TYPES: ReadonlySet<string> = new Set(["REFUND", "BENEFIT", "ADDITIONAL_TIME"]);

function readAlternative(entry: unknown): DisputeAlternative[] {
  const id = firstString(entry, [["id"]]);
  const type = firstString(entry, [["type"]])?.toUpperCase();
  if (!id || !type || !ALTERNATIVE_TYPES.has(type)) return [];
  const metadata = pick(entry, "metadata");
  const stated = pick(metadata, "maxAmount");
  const maxAmountCents = centsOf(stated);
  // A cap iFood stated and we cannot read is never "no cap": the alternative is not offered.
  if (stated !== undefined && stated !== null && maxAmountCents === null) return [];
  const minutes = listOf(metadata, "allowedsAdditionalTimeInMinutes")
    .map(Number)
    .filter((value) => Number.isInteger(value) && value > 0);
  return [
    {
      id,
      type: type as DisputeAlternative["type"],
      maxAmountCents,
      allowedMinutes: minutes,
    },
  ];
}

/** The https photos the buyer sent; any other scheme is dropped. */
function readEvidences(metadata: unknown): string[] {
  return listOf(metadata, "evidences")
    .map((entry) => (typeof entry === "string" ? entry : asString(pick(entry, "url"))))
    .filter((url): url is string => typeof url === "string" && url.startsWith("https://"));
}

function sumOf(items: readonly DisputeItem[]): number | null {
  const amounts = items.map((item) => item.amountCents);
  return amounts.length > 0 && amounts.every((value) => value !== null) ? amounts.reduce((a, b) => a! + b!, 0) : null;
}

function readOpened(payload: unknown, metadata: unknown, disputeId: string): NormalizedDisputeEvent {
  const items = listOf(metadata, "garnishItems").flatMap(readItem);
  return {
    kind: "opened",
    dispute: {
      disputeId,
      action: firstString(metadata, [["action"]]) ?? "UNKNOWN",
      handshakeType: firstString(metadata, [["handshakeType"]]),
      reason: firstString(metadata, [["reason"], ["handshakeGroup"]]),
      message: firstString(metadata, [["message"]]),
      evidenceUrls: readEvidences(metadata),
      items,
      requestedAmountCents: centsOf(pick(metadata, "amount")) ?? sumOf(items),
      expiresAt: firstDate(metadata, [["expiresAt"]]),
      openedAt: firstDate(metadata, [["createdAt"]]) ?? firstDate(payload, [["createdAt"]]),
      timeoutAction: firstString(metadata, [["timeoutAction"]]),
      alternatives: listOf(metadata, "alternatives").flatMap(readAlternative),
      rejectReasons: listOf(metadata, "negotiationReasons").flatMap(readReason),
      acceptReasons: listOf(metadata, "acceptCancellationReasons").flatMap(readReason),
    },
  };
}

function readSettled(payload: unknown, metadata: unknown, disputeId: string): NormalizedDisputeEvent {
  const status = firstString(metadata, [["status"]])?.toUpperCase() ?? "";
  const selected = pick(metadata, "selectedDisputeAlternative");
  return {
    kind: "settled",
    settlement: {
      disputeId,
      outcome: OUTCOMES.has(status) ? (status as DisputeOutcome) : "OTHER",
      at: firstDate(metadata, [["createdAt"]]) ?? firstDate(payload, [["createdAt"]]),
      amountCents: centsOf(pick(selected, "metadata", "amount")) ?? centsOf(pick(metadata, "amount")),
    },
  };
}

/** The dispute an iFood delivery opens or closes, or null for any other event. */
export function readIfoodDispute(payload: unknown, eventType: string): NormalizedDisputeEvent | null {
  const code = eventType.toUpperCase();
  const opened = DISPUTE_OPENED.has(code);
  if (!opened && !DISPUTE_SETTLED.has(code)) return null;
  const metadata = pick(payload, "metadata");
  const disputeId = firstString(metadata, [["disputeId"], ["id"]]);
  if (!disputeId) return null;
  return opened ? readOpened(payload, metadata, disputeId) : readSettled(payload, metadata, disputeId);
}

/** The path and body of one answer. */
function requestOf(answer: DisputeAnswer): { path: string; body: unknown } {
  if (answer.kind === "ACCEPT") return { path: "accept", body: answer.reasonCode ? { reason: answer.reasonCode } : undefined };
  if (answer.kind === "REJECT") return { path: "reject", body: { reason: answer.reasonCode } };
  const { alternative } = answer;
  const metadata =
    alternative.type === "ADDITIONAL_TIME"
      ? { additionalTimeInMinutes: answer.minutes }
      : { amount: { value: String(answer.amountCents), currency: "BRL" } };
  return { path: `alternatives/${encodeURIComponent(alternative.id)}`, body: { type: alternative.type, metadata } };
}

/** iFood's refusal codes, as the engine names them; any other final 4xx is REFUSED. */
const FAILURE_OF: readonly [string, DisputeFailureCode][] = [
  ["DISPUTE_ALREADY_ANSWERED", "ALREADY_ANSWERED"],
  ["DISPUTE_NOT_FOUND", "NOT_FOUND"],
  ["INVALID_REASON", "INVALID_REASON"],
  ["INVALID_AMOUNT", "INVALID_AMOUNT"],
];

function failureOf(status: number, message: string): DisputeFailureCode {
  const named = FAILURE_OF.find(([code]) => message.includes(code));
  if (named) return named[1];
  if (status === 422) return "ALREADY_ANSWERED";
  return status === 404 ? "NOT_FOUND" : "REFUSED";
}

/** Send one answer. */
async function answerIfoodDispute(
  ctx: AdapterCallContext,
  target: { externalOrderId: string; disputeId: string },
  answer: DisputeAnswer,
): Promise<DisputeAnswerResult> {
  const { path, body } = requestOf(answer);
  const result = await answered(async () => {
    const response = await withIfoodToken(ctx, (token) =>
      ctx.http({
        method: "POST",
        url: `${IFOOD_API}/order/v1.0/disputes/${encodeURIComponent(target.disputeId)}/${path}`,
        headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    );
    if (response === null) return { kind: "retry", reason: "iFood refused the token" };
    return "kind" in response ? response : outboundResultOf(response);
  });
  if (result.kind !== "refused") return result;
  return { kind: "refused", status: result.status, message: result.message, code: result.own ? "REFUSED" : failureOf(result.status, result.message) };
}

/** iFood's disputes API. */
export const IFOOD_DISPUTES: MarketplaceDisputeApi = { answer: answerIfoodDispute };
