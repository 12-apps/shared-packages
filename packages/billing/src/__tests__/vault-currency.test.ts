// @vitest-environment node
/**
 * Saving the card of a subscription charged in another currency (FUT-5898).
 *
 * A dollar subscription is collected at the first provider of the chain that
 * charges dollars by card, so its card is saved THERE — a card saved at the
 * reais head is one no cycle of it could ever charge.
 */
import { describe, expect, it, vi } from "vitest";

import { createCardVault } from "../server/vault";
import { MERCHANT, TARGET, fakeDirectory, fakeGateway, fakeInstruments, fakePayments } from "./fixtures";

function vault(currency: string | undefined, collector: string | null) {
  const gateway = { ...fakeGateway(), providerFor: vi.fn(async () => collector) };
  const { payments } = fakePayments(gateway, "reais-head");
  const subscriptions = fakeDirectory({ ...TARGET, ...(currency ? { currency } : {}) });
  const cards = createCardVault({ payments, merchant: MERCHANT, enabled: async () => true, subscriptions, instruments: fakeInstruments() });
  return { cards, gateway, subscriptions };
}

describe("a dollar subscription's card", () => {
  it("is vaulted at the provider that charges dollars, with that provider's customer", async () => {
    const { cards: dollarCards, gateway, subscriptions } = vault("USD", "dollars");
    expect((await dollarCards.begin("owner-1")).ok).toBe(true);
    expect(gateway.providerFor).toHaveBeenCalledWith(MERCHANT, "USD", "CARD");
    expect(subscriptions.findTarget).toHaveBeenLastCalledWith("owner-1", "dollars");
    expect((gateway.beginVault.mock.calls[0] as unknown[])[2]).toBe("dollars");

    await dollarCards.complete("owner-1", "sess-1");
    expect((gateway.completeVault.mock.calls[0] as unknown[])[2]).toBe("dollars");
  });

  it("is refused as a provider that cannot vault when nobody charges dollars", async () => {
    const { cards: unroutable, gateway } = vault("USD", null);
    await expect(unroutable.begin("owner-1")).resolves.toEqual({ ok: false, rejection: "provider-cannot-vault" });
    expect(gateway.beginVault).not.toHaveBeenCalled();
  });
});

describe("a gateway that predates providerFor", () => {
  it("refuses to place a dollar subscription's card rather than saving it at the reais head", async () => {
    const gateway = fakeGateway();
    const { payments } = fakePayments(gateway, "reais-head");
    const headOnly = createCardVault({
      payments,
      merchant: MERCHANT,
      enabled: async () => true,
      subscriptions: fakeDirectory({ ...TARGET, currency: "USD" }),
      instruments: fakeInstruments(),
    });
    await expect(headOnly.begin("owner-1")).resolves.toEqual({ ok: false, rejection: "provider-cannot-vault" });
    expect(gateway.beginVault).not.toHaveBeenCalled();
  });
});

describe("a reais subscription's card", () => {
  it("stays at the chain head, without asking which provider charges reais", async () => {
    for (const currency of [undefined, "BRL"]) {
      const { cards: reaisCards, gateway } = vault(currency, "dollars");
      await reaisCards.begin("owner-1");
      expect(gateway.providerFor).not.toHaveBeenCalled();
      // Not named: the gateway resolves the head itself, as before.
      expect(gateway.beginVault.mock.calls[0]).toHaveLength(2);
    }
  });
});
