import { createHash } from "node:crypto";

import type { AdapterCallContext, MarketplaceHttpResponse, OutboundResult } from "../core/adapter";
import { parseJsonSafeIntegers } from "../core/json-safe-integers";

/**
 * The 99Food Open Platform client (FUT-7704): one call, and what it answered.
 *
 * - One host, for the test app and the live one alike: the app's own
 *   credentials say which it is.
 * - An error arrives as HTTP 200, so an answer is judged by its `errno` (0 is
 *   success), never by the status.
 * - Ids are 64-bit integers. An answer's arrive as exact strings
 *   (`parseJsonSafeIntegers`); one sent as an integer is a `bigint`.
 */
export const NINETY_NINE_FOOD_API_URL = "https://openapi.99food.com";

/** The flat fields of a call. An integer above 2^53 is a `bigint` (or its digits as a string), never a `number`. */
export type NinetyNineFoodFields = Readonly<Record<string, string | number | bigint | boolean>>;

/** One answer: the data, 99Food's own error, or no answer worth reading (a retry). */
export type NinetyNineFoodAnswer =
  | { kind: "ok"; data: unknown }
  | { kind: "errno"; errno: number; message: string }
  | Extract<OutboundResult, { kind: "retry" }>;

export interface NinetyNineFoodRequest {
  method: "GET" | "POST";
  /** From the host: `/v1/order/order/detail`. */
  path: string;
  /** The query of a GET, the JSON body of a POST. */
  fields: NinetyNineFoodFields;
}

const MESSAGE_LIMIT = 300;
/** Fields that grant access, or prove it: a text that repeats one is never handed on. */
const SECRET_FIELDS = ["app_secret", "auth_token", "sign"];

/** One flat JSON object; a `bigint` is written digit by digit, as an integer. */
function jsonBody(fields: NinetyNineFoodFields): string {
  const members = Object.entries(fields).map(
    ([name, value]) => `${JSON.stringify(name)}:${typeof value === "bigint" ? value.toString() : JSON.stringify(value)}`,
  );
  return `{${members.join(",")}}`;
}

const queryOf = (fields: NinetyNineFoodFields): string =>
  new URLSearchParams(Object.entries(fields).map(([name, value]) => [name, String(value)])).toString();

/** A secret as it can appear in a text: raw, or URL-encoded either way. */
const formsOf = (secret: string): string[] => [secret, new URLSearchParams({ v: secret }).toString().slice(2), encodeURIComponent(secret)];

/** `text` without the call's secrets, as sent or URL-encoded, cut to a loggable length. */
function safeText(text: string, ctx: AdapterCallContext, fields: NinetyNineFoodFields): string {
  const secrets = [ctx.credentials.clientSecret, ...SECRET_FIELDS.map((name) => String(fields[name] ?? ""))];
  const forms = secrets.filter((secret) => secret !== "").flatMap(formsOf);
  return forms.reduce((safe, form) => safe.replaceAll(form, "[redacted]"), text).slice(0, MESSAGE_LIMIT);
}

/** The answer's envelope `{errno, errmsg, data}`, or a retry when there is none. */
function answerOf(response: MarketplaceHttpResponse): NinetyNineFoodAnswer {
  if (response.status < 200 || response.status > 299) return { kind: "retry", reason: `99Food answered HTTP ${response.status}` };
  let envelope: { errno?: unknown; errmsg?: unknown; data?: unknown } | null;
  try {
    envelope = parseJsonSafeIntegers(response.body) as typeof envelope;
  } catch {
    envelope = null;
  }
  if (typeof envelope?.errno !== "number") return { kind: "retry", reason: "99Food answered without an errno" };
  if (envelope.errno === 0) return { kind: "ok", data: envelope.data };
  return { kind: "errno", errno: envelope.errno, message: typeof envelope.errmsg === "string" ? envelope.errmsg : "" };
}

/** Make one call. Never throws: a network error or a timeout is a retry. */
export async function ninetyNineFoodCall(ctx: AdapterCallContext, request: NinetyNineFoodRequest): Promise<NinetyNineFoodAnswer> {
  const { method, path, fields } = request;
  const url = `${NINETY_NINE_FOOD_API_URL}${path}`;
  try {
    const answer = answerOf(
      await ctx.http(
        method === "GET"
          ? { method, url: `${url}?${queryOf(fields)}`, headers: {} }
          : { method, url, headers: { "Content-Type": "application/json" }, body: jsonBody(fields) },
      ),
    );
    return answer.kind === "errno" ? { ...answer, message: safeText(answer.message, ctx, fields) } : answer;
  } catch (error) {
    return { kind: "retry", reason: safeText(error instanceof Error ? error.message : String(error), ctx, fields) };
  }
}

/**
 * `sign`: the MD5, in lowercase hex, of the fields as `name=value` joined by
 * `&` in the order of their names, followed by the app's secret. A field with
 * an empty value is left out, and so is `sign` itself.
 */
export function ninetyNineFoodSign(fields: NinetyNineFoodFields, appSecret: string): string {
  const text = Object.keys(fields)
    .filter((name) => name !== "sign" && fields[name] !== "")
    .sort()
    .map((name) => `${name}=${String(fields[name])}`)
    .join("&");
  // MD5 is what 99Food's API asks for; nothing of ours is protected by it.
  return createHash("md5").update(text + appSecret, "utf8").digest("hex");
}

/**
 * A `POST` signed as the APP, for the calls that name no store: `app_id`,
 * `timestamp` and `sign` are added. `appId` is the form that call takes the id
 * in: most take the digits as a string, and `getAuthorizedShops` only an
 * integer (a string there is errno 10001).
 */
export async function ninetyNineFoodSignedCall(
  ctx: AdapterCallContext,
  request: { path: string; fields: NinetyNineFoodFields; appId: "string" | "integer" },
): Promise<NinetyNineFoodAnswer | Extract<OutboundResult, { kind: "refused" }>> {
  const { clientId, clientSecret } = ctx.credentials;
  if (request.appId === "integer" && !/^[1-9]\d*$/.test(clientId)) {
    return { kind: "refused", status: 0, message: "the 99Food app id is not a number", own: true };
  }
  const fields: NinetyNineFoodFields = {
    ...request.fields,
    app_id: request.appId === "integer" ? BigInt(clientId) : clientId,
    timestamp: Math.floor(ctx.now.getTime() / 1000),
  };
  return ninetyNineFoodCall(ctx, {
    method: "POST",
    path: request.path,
    fields: { ...fields, sign: ninetyNineFoodSign(fields, clientSecret) },
  });
}
