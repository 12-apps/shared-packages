import { afterEach, describe, expect, it, vi } from "vitest";

import { postCheckoutJson, postCheckoutOrder } from "../host-checkout";

const order = { method: "PIX", merchantId: "shop", buyer: {} };
const copy = {
  failed: "The order could not be placed.",
  network: "Check your connection.",
  staleSession: "Sign in again to place the order.",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("postCheckoutOrder", () => {
  it("posts the regular order command with default Fetch options and unwraps the result", async () => {
    const data = { orderId: "order-1", totalCents: 4330 };
    const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ data }));
    vi.stubGlobal("fetch", send);

    await expect(postCheckoutOrder("/api/checkout", order, copy)).resolves.toEqual({ ok: true, data });
    expect(send).toHaveBeenCalledExactlyOnceWith("/api/checkout", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(order),
    });
  });

  it("uses the local session remedy even when a 401 includes a structured error", async () => {
    const refused = { code: "EXPIRED_TOKEN", error: "Unauthorized", field: "email" };
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(Response.json(refused, { status: 401 })));

    await expect(postCheckoutOrder("/api/checkout", order, copy)).resolves.toEqual({
      ok: false, error: { code: "SESSION_REFUSED", message: copy.staleSession, field: null },
    });
  });

  it("uses the caller's fallback when a refusal has no JSON envelope", async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response("Unavailable", { status: 503 }));
    vi.stubGlobal("fetch", send);

    await expect(postCheckoutOrder("/api/checkout", order, { ...copy, refusalCode: "CHECKOUT_UNAVAILABLE" })).resolves.toEqual({
      ok: false, error: { code: "CHECKOUT_UNAVAILABLE", message: copy.failed, field: null },
    });
  });

  it("uses the connection copy if the request never reaches the server", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed")));

    await expect(postCheckoutOrder("/api/checkout", order, copy)).resolves.toEqual({
      ok: false, error: { code: "NETWORK", message: copy.network, field: null },
    });
  });
});

describe("postCheckoutJson", () => {
  it("preserves the host's session, referrer, and cancellation options", async () => {
    const signal = new AbortController().signal;
    const response = Response.json({ data: null });
    const send = vi.fn<typeof fetch>().mockResolvedValue(response);
    const options = { cache: "no-store", credentials: "same-origin", referrerPolicy: "no-referrer", signal } as const;

    await expect(postCheckoutJson("/checkout", order, options, send)).resolves.toBe(response);
    expect(send).toHaveBeenCalledExactlyOnceWith("/checkout", {
      ...options, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(order),
    });
  });
});
