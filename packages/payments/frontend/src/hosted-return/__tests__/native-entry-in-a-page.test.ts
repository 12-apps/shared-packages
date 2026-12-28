// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { rememberHostedOrder } from "../../components/checkout/hosted-return";
import type { CheckoutOrder } from "../../components/checkout/types";

/**
 * The native entry in a react-native-web bundle (FUT-7155): the
 * `react-native` condition names `index.native.ts`, and Metro's `web` platform
 * gives it the plain `./hosted-page`. The host's store and link must be the
 * ones the rule reads there too.
 */
const STORE = "acai-da-praia";
const BASKET = { signature: "acai", ready: true };
const ORDER: CheckoutOrder = {
  orderId: "o1",
  status: "AWAITING_PAYMENT",
  method: "PIX",
  totalCents: 550,
  subtotalCents: 550,
  discountTotalCents: 0,
  appliedDiscounts: [],
  totalLabel: "R$ 5,50",
};

describe("the react-native hosted-return entry in a page", () => {
  afterEach(() => {
    window.sessionStorage.clear();
    window.history.replaceState(null, "", "/");
    vi.resetModules();
  });

  it("gives the host the store the rule parks in", async () => {
    const native = await import("../index.native");
    rememberHostedOrder(ORDER, { tenantSlug: STORE, basket: BASKET.signature, handoff: true });

    const raw = native.hostedOrderStorage.getItem(native.HOSTED_ORDER_STORAGE_KEY);
    expect(JSON.parse(raw ?? "null")).toMatchObject({ order: ORDER, tenantSlug: STORE });
    expect(native.hostedCheckoutReturnPending(STORE, BASKET)).toBe(true);

    native.hostedOrderStorage.removeItem(native.HOSTED_ORDER_STORAGE_KEY);
    expect(window.sessionStorage.getItem(native.HOSTED_ORDER_STORAGE_KEY)).toBeNull();

    native.hostedOrderStorage.setItem("k", "v");
    expect(window.sessionStorage.getItem("k")).toBe("v");
  });

  it("reads the page's address until a link is handed in, then the link", async () => {
    const native = await import("../index.native");
    window.history.replaceState(null, "", "/checkout?slug=1");
    expect(native.hostedCheckoutReturnPending(STORE)).toBe(true);

    native.setHostedReturnUrl("myshop://checkout?utm_source=slug");
    expect(native.hostedCheckoutReturnPending(STORE)).toBe(false);

    native.setHostedReturnUrl("myshop://checkout?a=1&order%5Fnsu=o1#top");
    expect(native.hostedCheckoutReturnPending(STORE)).toBe(true);
  });

  it.each([null, "", "myshop://checkout", "https://shop.example.test/checkout#/pay?slug=1"])(
    "reads no return in %s, whatever the address says",
    async (url) => {
      const native = await import("../index.native");
      window.history.replaceState(null, "", "/checkout?slug=1");
      native.setHostedReturnUrl(url);
      expect(native.hostedCheckoutReturnPending(STORE)).toBe(false);
    },
  );
});
