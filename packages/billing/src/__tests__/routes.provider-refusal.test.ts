/**
 * The provider's own answer while saving a card, worded (FUT-5999): a card it
 * refused (a decline, a 3DS demand no server can run) or a failure a retry may
 * clear is something the owner reads — never "internal error". A host that has
 * not worded `cardFailed` keeps the old behaviour: the error propagates.
 */
import { describe, expect, it } from "vitest";

import { ProviderRequestError } from "@12-apps/payments-backend";

import { createApiBilling, type BillingActor, type BillingApiCopy } from "../server";
import type { WireRequest, WireRoute } from "@12-apps/wiring";
import { MERCHANT, TARGET, fakeDirectory, fakeGateway, fakeInstruments, fakePayments } from "./fixtures";

const BASE: BillingApiCopy = {
  rejections: {
    "no-platform-account": { status: 503, message: "Subscription billing is not configured here." },
    "no-subscription": { status: 404, message: "There is no subscription to attach a card to." },
    "provider-cannot-vault": { status: 503, message: "The active acquirer cannot save cards." },
  },
  detachFailed: { status: 502, message: "Could not reach the provider to remove the card." },
  invalidSession: { status: 400, message: "A vault session id is required." },
};
const WORDED: BillingApiCopy = {
  ...BASE,
  cardFailed: {
    refused: { status: 422, message: "The card was not accepted." },
    unreachable: { status: 502, message: "The provider could not be reached." },
  },
};

function surface(copy: BillingApiCopy) {
  const gateway = fakeGateway();
  const { payments } = fakePayments(gateway);
  const api = createApiBilling({
    payments,
    merchant: MERCHANT,
    enabled: async () => true,
    subscriptions: fakeDirectory(TARGET),
    instruments: fakeInstruments([], []),
    copy,
  });
  return { api, gateway };
}

function route(routes: readonly WireRoute<BillingActor>[], method: string, path: string): WireRoute<BillingActor> {
  const found = routes.find((each) => each.method === method && each.path === path);
  if (!found) throw new Error(`no ${method} ${path}`);
  return found;
}

function request(body?: unknown): WireRequest<BillingActor> {
  return { actor: { ownerId: "owner-1" }, params: {}, query: {}, body } as WireRequest<BillingActor>;
}

const refusedCard = (): ProviderRequestError =>
  new ProviderRequestError("stripe", "Stripe SetupIntent needs the cardholder to authenticate (3DS).", { retriable: false });
const outage = (): ProviderRequestError => new ProviderRequestError("pagbank", "timeout", { retriable: true });

describe("saving a card the provider answered", () => {
  it("words a card the provider refused", async () => {
    const { api, gateway } = surface(WORDED);
    gateway.completeVault.mockRejectedValueOnce(refusedCard());

    await expect(route(api.routes, "POST", "/card").handle(request({ token: "pm_3ds" }))).resolves.toEqual({
      status: 422,
      body: { message: "The card was not accepted." },
    });
  });

  it("words a provider a retry may reach", async () => {
    const { api, gateway } = surface(WORDED);
    gateway.completeVault.mockRejectedValueOnce(outage());

    await expect(route(api.routes, "POST", "/card").handle(request({ token: "blob" }))).resolves.toEqual({
      status: 502,
      body: { message: "The provider could not be reached." },
    });
  });

  it("lets anything that is not the provider's answer propagate", async () => {
    const { api, gateway } = surface(WORDED);
    gateway.completeVault.mockRejectedValueOnce(new Error("database down"));

    await expect(route(api.routes, "POST", "/card").handle(request({ token: "blob" }))).rejects.toThrow("database down");
  });

  it("keeps the old behaviour for a host that has not worded cardFailed", async () => {
    const { api, gateway } = surface(BASE);
    gateway.completeVault.mockRejectedValueOnce(refusedCard());

    await expect(route(api.routes, "POST", "/card").handle(request({ token: "pm_3ds" }))).rejects.toThrow(/3DS/);
  });
});

describe("opening a session the provider cannot equip", () => {
  it("says the acquirer cannot save cards, instead of an internal error (PagBank with no public key)", async () => {
    const { api, gateway } = surface(BASE);
    gateway.beginVault.mockRejectedValueOnce(
      new ProviderRequestError("pagbank", "PagBank connection carries no public key.", { retriable: false }),
    );

    await expect(route(api.routes, "POST", "/card/session").handle(request())).resolves.toEqual({
      status: 503,
      body: { message: "The active acquirer cannot save cards." },
    });
  });

  it("words a session a retry may open", async () => {
    const { api, gateway } = surface(WORDED);
    gateway.beginVault.mockRejectedValueOnce(outage());

    await expect(route(api.routes, "POST", "/card/session").handle(request())).resolves.toEqual({
      status: 502,
      body: { message: "The provider could not be reached." },
    });
  });
});

describe("assembly", () => {
  it("refuses cardFailed with an empty sentence", () => {
    expect(() =>
      surface({ ...WORDED, cardFailed: { refused: { status: 422, message: " " }, unreachable: WORDED.cardFailed!.unreachable } }),
    ).toThrow(/cardFailed\.refused/);
  });
});
