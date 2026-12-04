import { describe, expect, it, vi } from "vitest";

import { PT_BR_CHECKOUT_COPY } from "../pt-BR";
import { createCheckoutClient } from "../transport";

/** FUT-6219 — the error envelope's `declineReason` survives the transport. */
const copy = PT_BR_CHECKOUT_COPY.screens.transport;
const input = { orderId: "o1", token: "tok" } as never;

const answering = (body: unknown, status: number) =>
  createCheckoutClient({ copy, fetchImpl: vi.fn(async () => Response.json(body, { status })) });

describe("the transport carries a thrown decline's reason", () => {
  it("a 400 envelope with declineReason reaches the failure Result", async () => {
    const result = await answering({ error: "recusado", code: "CARD_DECLINED", field: null, declineReason: "INVALID_CARD" }, 400).charge(input);

    expect(result).toEqual({ ok: false, error: "recusado", code: "CARD_DECLINED", declineReason: "INVALID_CARD" });
  });

  it("an envelope without one stays exactly as before", async () => {
    const result = await answering({ error: "falhou", code: "PAYMENT_UNAVAILABLE", field: null }, 502).charge(input);

    expect(result).toEqual({ ok: false, error: "falhou", code: "PAYMENT_UNAVAILABLE" });
  });
});
