import {
  outboundResultOf,
  type AdapterCallContext,
  type MarketplaceHttpRequest,
  type MarketplaceHttpResponse,
  type OutboundResult,
} from "../core/adapter";
import type { LinkResult } from "../core/linking-port";
import type { MerchantInterruption, MerchantInterruptionInput, RemovalOutcome } from "../core/merchant-port";
import { IFOOD_API, bearer, ifoodTokenKey } from "./outbound";

/**
 * iFood's Merchant API INTERRUPTIONS, the calls both of their users make:
 * the store's automatic pause (`./pause.ts`, FUT-4851) and the closures a
 * person sets by hand on the store card (`./merchant.ts`, FUT-7393).
 *
 * - List: `GET /merchant/v1.0/merchants/{merchantId}/interruptions` (active and future).
 * - Create: `POST …/interruptions` with `{ id, description, start, end }`.
 * - Delete: `DELETE …/interruptions/{interruptionId}`.
 *
 * Seen on iFood's test merchant (2026-12-18, FUT-7393):
 * - The create answers 201 with iFood's OWN id (not the one sent).
 * - It echoes `start`/`end` as UTC with NO zone (sent `22:48:42-03:00`, got `01:48:42` the next day).
 * - The list shows a new interruption only about a minute later.
 * - A delete within that minute answers 409 `RecentlyCreatedInterruption`; later, 204.
 */

export const interruptionsUrl = (merchantId: string): string =>
  `${IFOOD_API}/merchant/v1.0/merchants/${encodeURIComponent(merchantId)}/interruptions`;

type Settled = Exclude<OutboundResult, { kind: "accepted" }>;

/** One authenticated call: the raw answer, or the result that ends it. */
export async function call(
  ctx: AdapterCallContext,
  request: Omit<MarketplaceHttpRequest, "headers"> & { json?: unknown },
): Promise<MarketplaceHttpResponse | Settled> {
  const auth = await bearer(ctx);
  if (!("token" in auth)) return auth.kind === "accepted" ? { kind: "retry", reason: "unexpected token answer" } : auth;
  const response = await ctx.http({
    method: request.method,
    url: request.url,
    headers: {
      Authorization: `Bearer ${auth.token}`,
      ...(request.json === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(request.json === undefined ? {} : { body: JSON.stringify(request.json) }),
  });
  // A 401 is a token that went stale under us: forget it, and the retry fetches another.
  if (response.status !== 401) return response;
  ctx.tokens.delete(ifoodTokenKey(ctx));
  return { kind: "retry", reason: "iFood refused the token" };
}

export const settled = (value: MarketplaceHttpResponse | Settled): value is Settled => "kind" in value;

/** The answer as anything but 2xx, read the engine's way. */
export function notOk(response: MarketplaceHttpResponse): Settled | null {
  const result = outboundResultOf(response);
  return result.kind === "accepted" ? null : result;
}

/** One interruption as the list answers it, read defensively, its times as iFood wrote them. */
export interface Interruption {
  id: string;
  start: string | null;
  end: string | null;
  description: string | null;
}

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);

function interruptionOf(entry: unknown): Interruption | null {
  const value = (entry ?? {}) as { id?: unknown; start?: unknown; end?: unknown; description?: unknown };
  if (typeof value.id !== "string" || value.id === "") return null;
  return { id: value.id, start: text(value.start), end: text(value.end), description: text(value.description) };
}

/** The interruptions on the merchant, or the result that ends the call. */
export async function listInterruptions(ctx: AdapterCallContext, merchantId: string): Promise<Interruption[] | Settled> {
  const response = await call(ctx, { method: "GET", url: interruptionsUrl(merchantId) });
  if (settled(response)) return response;
  const failure = notOk(response);
  if (failure) return failure;
  try {
    const parsed = JSON.parse(response.body === "" ? "[]" : response.body) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((entry: unknown) => interruptionOf(entry) ?? []);
  } catch {
    return { kind: "retry", reason: "iFood answered the interruption list with something that is not JSON" };
  }
}

/**
 * An iFood time as an instant. One with a zone (`Z` or an offset) is read as
 * written; one with none is UTC, which is what iFood echoes. Null when absent
 * or unreadable.
 */
function ifoodInstant(value: string | null): Date | null {
  if (value === null || value.trim() === "") return null;
  const zoned = /(?:[zZ]|[+-]\d{2}:?\d{2})$/u.test(value);
  const parsed = Date.parse(zoned ? value : `${value}Z`);
  return Number.isNaN(parsed) ? null : new Date(parsed);
}

/** An instant as iFood takes it: UTC, to the second, with its offset. */
const ifoodUtc = (date: Date): string => `${date.toISOString().slice(0, 19)}+00:00`;

const asMerchant = (entry: Interruption): MerchantInterruption => ({
  id: entry.id,
  description: entry.description,
  start: ifoodInstant(entry.start),
  end: ifoodInstant(entry.end),
});

/** A call that never got an answer is a retry. */
async function guarded<T>(run: () => Promise<LinkResult<T>>): Promise<LinkResult<T>> {
  try {
    return await run();
  } catch (error) {
    return { kind: "retry", reason: error instanceof Error ? error.message : String(error) };
  }
}

/** The interruptions on the merchant, with their times as instants. */
export function ifoodInterruptions(ctx: AdapterCallContext, merchantId: string): Promise<LinkResult<MerchantInterruption[]>> {
  return guarded(async () => {
    const list = await listInterruptions(ctx, merchantId);
    return Array.isArray(list) ? { kind: "ok", value: list.map(asMerchant) } : list;
  });
}

function parsedBody(body: string): unknown {
  try {
    return body === "" ? null : (JSON.parse(body) as unknown);
  } catch {
    return null;
  }
}

/**
 * Create one, under a fresh id of our own. iFood answers with ITS id and the
 * times it stored, and that answer is what the card shows, because the list
 * catches up only a minute later. An answer without an id keeps the one sent.
 */
export function ifoodInterrupt(
  ctx: AdapterCallContext,
  merchantId: string,
  input: MerchantInterruptionInput,
): Promise<LinkResult<MerchantInterruption>> {
  return guarded(async () => {
    const response = await call(ctx, {
      method: "POST",
      url: interruptionsUrl(merchantId),
      json: { id: input.key, description: input.description, start: ifoodUtc(input.start), end: ifoodUtc(input.end) },
    });
    if (settled(response)) return response;
    const failure = notOk(response);
    if (failure) return failure;
    return { kind: "ok", value: createdFrom(input, interruptionOf(parsedBody(response.body))) };
  });
}

/** The created interruption: iFood's echo, each field it left out from what was sent. */
function createdFrom(input: MerchantInterruptionInput, echoed: Interruption | null): MerchantInterruption {
  if (!echoed) return { id: input.key, description: input.description, start: input.start, end: input.end };
  return {
    id: echoed.id,
    description: echoed.description ?? input.description,
    start: ifoodInstant(echoed.start) ?? input.start,
    end: ifoodInstant(echoed.end) ?? input.end,
  };
}

/** iFood's code for a delete within about a minute of the create. */
const RECENTLY_CREATED = "RecentlyCreatedInterruption";

const tooRecent = (response: MarketplaceHttpResponse): boolean =>
  response.status === 409 && (parsedBody(response.body) as { error?: { code?: unknown } } | null)?.error?.code === RECENTLY_CREATED;

/** Delete one by its id. Already gone (404) is removed; too new (409 RecentlyCreatedInterruption) is `tooRecent`. */
export function ifoodRemoveInterruption(ctx: AdapterCallContext, merchantId: string, id: string): Promise<LinkResult<RemovalOutcome>> {
  return guarded(async () => {
    const response = await call(ctx, { method: "DELETE", url: `${interruptionsUrl(merchantId)}/${encodeURIComponent(id)}` });
    if (settled(response)) return response;
    if (response.status === 404) return { kind: "ok", value: "removed" };
    if (tooRecent(response)) return { kind: "ok", value: "tooRecent" };
    return notOk(response) ?? { kind: "ok", value: "removed" };
  });
}
