import { describe, expect, it } from "vitest";

import { NINETY_NINE_FOOD_API_URL, ninetyNineFoodCall, ninetyNineFoodSign, ninetyNineFoodSignedCall } from "..";
import { APP_ID, APP_SECRET, NOW, answer, openPlatform, store } from "./open-platform";

/** FUT-7704: the Open Platform client, against answers of the shapes FUT-6196 recorded. */

const PATH = "/v1/order/order/detail";

describe("ninetyNineFoodSign", () => {
  it("[S1] signs the example of 99Food's guide (docs page 1925, its JavaScript and Java samples)", () => {
    // The MD5 was computed apart, with md5sum, over
    // app_id=12345&page_no=1&page_size=30&timestamp=16238147951234567890abcdef1234567890abcdef.
    // The guide's own printed MD5 matches none of its samples, so it is not used here.
    const fields = { app_id: "12345", page_size: 30, page_no: 1, timestamp: 1623814795 };
    expect(ninetyNineFoodSign(fields, "1234567890abcdef1234567890abcdef")).toBe("dffab043c8a6a220901dffaa8dd46153");
  });

  it("[S2] leaves out an empty field and `sign` itself, whatever the order they came in", () => {
    const fields = { timestamp: 1623814795, sign: "old", page_no: 1, app_id: "12345", remark: "", page_size: 30 };
    expect(ninetyNineFoodSign(fields, "1234567890abcdef1234567890abcdef")).toBe("dffab043c8a6a220901dffaa8dd46153");
  });

  it("[S3] signs a 64-bit id by its exact digits, a string or an integer alike", () => {
    expect(ninetyNineFoodSign({ app_id: BigInt(APP_ID) }, "s")).toBe(ninetyNineFoodSign({ app_id: APP_ID }, "s"));
  });
});

describe("ninetyNineFoodSignedCall", () => {
  const signedBody = async (appId: "string" | "integer") => {
    const platform = openPlatform({ other: [answer(0, "ok", "[]")] });
    await ninetyNineFoodSignedCall(store(platform.http).at(0), { path: "/v1/x", fields: { page_no: 1 }, appId });
    return platform.requests[0];
  };
  const sign = ninetyNineFoodSign({ app_id: APP_ID, page_no: 1, timestamp: NOW / 1000 }, APP_SECRET);

  it("[S4] sends a 19-digit app id as an exact integer where the call takes one", async () => {
    const headers = { "Content-Type": "application/json" };
    const body = `{"page_no":1,"app_id":1152921557674426643,"timestamp":${NOW / 1000},"sign":"${sign}"}`;
    expect(await signedBody("integer")).toEqual({ method: "POST", url: `${NINETY_NINE_FOOD_API_URL}/v1/x`, headers, body });
  });

  it("[S5] and as a string everywhere else, under the same signature", async () => {
    const body = `{"page_no":1,"app_id":"1152921557674426643","timestamp":${NOW / 1000},"sign":"${sign}"}`;
    expect((await signedBody("string"))?.body).toBe(body);
  });

  it("[S6] refuses an app id that is not a number, as our own fault, without calling", async () => {
    const platform = openPlatform({});
    const ctx = { ...store(platform.http).at(0), credentials: { clientId: "app-id", clientSecret: "s", webhookSecret: null } };
    expect(await ninetyNineFoodSignedCall(ctx, { path: "/v1/x", fields: {}, appId: "integer" })).toEqual({
      kind: "refused",
      status: 0,
      message: "the 99Food app id is not a number",
      own: true,
    });
    expect(platform.requests).toEqual([]);
  });
});

describe("ninetyNineFoodCall", () => {
  const get = (platform: ReturnType<typeof openPlatform>) =>
    ninetyNineFoodCall(store(platform.http).at(0), { method: "GET", path: PATH, fields: { order_id: "5764607801871631353", auth_token: "tok+1/=" } });

  it("[N1] sends a GET's fields in the query, and reads a 64-bit id without losing a digit", async () => {
    const platform = openPlatform({ other: [answer(0, "ok", '{"order_id":5764607801871631353}')] });
    expect(await get(platform)).toEqual({ kind: "ok", data: { order_id: "5764607801871631353" } });
    const url = `${NINETY_NINE_FOOD_API_URL}${PATH}?order_id=5764607801871631353&auth_token=tok%2B1%2F%3D`;
    expect(platform.requests).toEqual([{ method: "GET", url, headers: {} }]);
  });

  it("[N2] judges by errno: an HTTP 200 that carries one is an error", async () => {
    const platform = openPlatform({ other: [answer(12004, "Error retrieving the order")] });
    expect(await get(platform)).toEqual({ kind: "errno", errno: 12004, message: "Error retrieving the order" });
  });

  it("[N3] an answer with no errno, or not an HTTP 2xx, is a retry", async () => {
    for (const body of ["<html>", "null", "{}", '{"errno":"0"}']) {
      expect(await get(openPlatform({ other: [{ status: 200, body }] }))).toEqual({ kind: "retry", reason: "99Food answered without an errno" });
    }
    expect(await get(openPlatform({ other: [{ status: 502, body: "bad gateway" }] }))).toEqual({ kind: "retry", reason: "99Food answered HTTP 502" });
  });

  it("[N4] never hands on the token or the secret that an error text repeats, as sent or URL-encoded", async () => {
    const leaked = `token tok+1/= tok%2B1%2F%3D secret ${APP_SECRET} ${encodeURIComponent(APP_SECRET)}`;
    const safe = "token [redacted] [redacted] secret [redacted] [redacted]";
    expect(await get(openPlatform({ other: [answer(10001, leaked)] }))).toEqual({ kind: "errno", errno: 10001, message: safe });
    expect(await get(openPlatform({ other: [new Error(leaked)] }))).toEqual({ kind: "retry", reason: safe });
  });

  it("[N5] cuts a long error text", async () => {
    const said = await get(openPlatform({ other: [answer(10001, "x".repeat(5000))] }));
    expect(said).toEqual({ kind: "errno", errno: 10001, message: "x".repeat(300) });
  });

  it("[N6] never hands on the signature that an error text repeats", async () => {
    const signed = async (reply: (sign: string) => ReturnType<typeof answer>) => {
      const sent: string[] = [];
      const { at } = store(async (request) => {
        const { sign } = JSON.parse(request.body ?? "{}") as { sign: string };
        sent.push(sign);
        return reply(sign);
      });
      const said = await ninetyNineFoodSignedCall(at(0), { path: "/v1/x", fields: { page_no: 1 }, appId: "string" });
      expect(sent).toEqual([expect.stringMatching(/^[0-9a-f]{32}$/)]);
      return said;
    };
    const safe = "bad sign [redacted]";
    expect(await signed((sign) => answer(10104, `bad sign ${sign}`))).toEqual({ kind: "errno", errno: 10104, message: safe });
    const lost = (sign: string): never => {
      throw new Error(`bad sign ${sign}`);
    };
    expect(await signed(lost)).toEqual({ kind: "retry", reason: safe });
  });
});
