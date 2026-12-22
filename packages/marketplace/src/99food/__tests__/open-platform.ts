import type { AdapterCallContext, MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import { scriptedHttp } from "../../__tests__/scripted-http";

/** The Open Platform as recorded in FUT-6196: every answer an HTTP 200 with an `errno`. Ids, tokens and the secret are made up. */

export const NOW = Date.parse("2026-12-21T12:00:00.000Z");
/** 19 digits, above 2^53: as a JavaScript number its last digits change. */
export const APP_ID = "1152921557674426643";
export const APP_SECRET = "made-up app+secret/1=";
export const SHOP = "shop-1";
const GET = "/v1/auth/authtoken/get";
const REFRESH = "/v1/auth/authtoken/refresh";

/** One answer's envelope. `data` is the raw JSON text, so an id keeps its digits. */
export const answer = (errno: number, errmsg: string, data = "{}"): MarketplaceHttpResponse => ({
  status: 200,
  body: `{"errno":${errno},"errmsg":${JSON.stringify(errmsg)},"requestId":"r","time":1,"data":${data}}`,
});
export const tokenAnswer = (token: string, expiresAtMs: number) =>
  answer(0, "ok", `{"app_id":${APP_ID},"app_shop_id":"${SHOP}","auth_token":"${token}","token_expiration_time":${expiresAtMs / 1000}}`);
export const EXPIRED = answer(10102, "The store authorization information has expired");
export const NOT_AUTHORIZED = answer(10101, "The store authorization information does not exist");
export const BAD_SECRET = answer(14106, "Application key information failed inspection");
export const REFRESHED = answer(0, "ok", "true");

type Answers = readonly (MarketplaceHttpResponse | Error)[];

/** 99Food answering `get`, `refresh` and every other path from its own list, in order (the last repeats). */
export function openPlatform(script: { get?: Answers; refresh?: Answers; other?: Answers }) {
  const asked = { get: 0, refresh: 0, other: 0 };
  const scripted = scriptedHttp((request) => {
    const { pathname } = new URL(request.url);
    const kind = pathname === GET ? "get" : pathname === REFRESH ? "refresh" : "other";
    const list = script[kind] ?? [];
    const next = list[Math.min(asked[kind], list.length - 1)];
    asked[kind] += 1;
    if (!next) throw new Error(`unscripted ${kind}`);
    if (next instanceof Error) throw next;
    return next;
  });
  /** Each request as `get`, `refresh` or its path, in the order they were made. */
  const paths = () => scripted.requests.map((request) => new URL(request.url).pathname.replace("/v1/auth/authtoken/", ""));
  return { ...scripted, paths };
}

/** A store's calls through one engine: one token cache, a clock the case moves, and how often the connection was flagged. */
export function store(http: (request: MarketplaceHttpRequest) => Promise<MarketplaceHttpResponse>) {
  const tokens: AdapterCallContext["tokens"] = new Map();
  const flagged = { times: 0 };
  const at = (ms: number, merchantId: string | undefined = SHOP): AdapterCallContext => ({
    http,
    credentials: { clientId: APP_ID, clientSecret: APP_SECRET, webhookSecret: null },
    environment: "PRODUCTION",
    tokens,
    now: new Date(NOW + ms),
    merchantId,
    connectionRefused: async () => {
      flagged.times += 1;
    },
  });
  return { at, tokens, flagged };
}
