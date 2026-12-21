import type { OpenDeliveryDialect } from "../open-delivery/client";
import { NINETY_NINE_FOOD_API_URL } from "./client";
import { NINETY_NINE_FOOD_PROVIDER } from "./normalize";

/**
 * 99Food's Open Delivery DIALECT: v1.7.1 as the standard writes it. The calls
 * themselves (the grant, the order fetch, confirm, requestCancellation, the
 * status steps) are `../open-delivery/`'s; this file only says where and how
 * 99Food takes them.
 *
 * - Token: `POST /oauth/token`, form-encoded `client_id`, `client_secret`,
 *   `grant_type=client_credentials`.
 * - Bodies: plain JSON; no request signature.
 *
 * The base is an assumption. 99Food's documents name only the path
 * `/v4/opendelivery`; the host is the Open Platform's, and no call under it
 * has been seen to work. It has a login of its own (its `client_id` joins the
 * app's id and the store's), never the per-store token of `./token.ts`.
 * FUT-7706 to FUT-7709 replace every call made through this dialect.
 */

const BASE = `${NINETY_NINE_FOOD_API_URL}/v4/opendelivery`;

/** 99Food's dialect. One base: the app's credentials say which environment it is. */
export function ninetyNineFoodDialect(): OpenDeliveryDialect {
  return {
    provider: NINETY_NINE_FOOD_PROVIDER,
    name: "99Food",
    bases: { SANDBOX: BASE, PRODUCTION: BASE },
    tokenGrant: (ctx) => ({
      contentType: "application/x-www-form-urlencoded",
      body: new URLSearchParams({
        client_id: ctx.credentials.clientId,
        client_secret: ctx.credentials.clientSecret,
        grant_type: "client_credentials",
      }).toString(),
    }),
    serialize: (body) => JSON.stringify(body),
  };
}
