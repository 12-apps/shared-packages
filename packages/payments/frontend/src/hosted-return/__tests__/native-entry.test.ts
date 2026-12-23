// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as webPage from "../../components/checkout/hosted-page";
import * as nativePage from "../../components/checkout/hosted-page.native";
import { rememberHostedOrder, takeHostedOrder } from "../../components/checkout/hosted-return";
import type { CheckoutOrder } from "../../components/checkout/types";
import * as web from "../index";
import * as native from "../index.native";

/**
 * The native entry on a runtime with no page (FUT-7155): node has no `window`,
 * and `./hosted-page` is redirected to the file Metro would pick. The rule
 * under test is the web's own copy; what is proven here is that it gives the
 * same answers over the phone's store and link.
 */
vi.mock("../../components/checkout/hosted-page", () => import("../../components/checkout/hosted-page.native"));

/** The twin answers every question the web file does, with the same types. */
const PARITY: typeof webPage = nativePage;

const STORE = "acai-da-praia";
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
const MINUTE = 60_000;

const basketOf = (productId: string): native.CheckoutBasketIdentity => ({ signature: productId, ready: true });
const RAISED = basketOf("acai");
const EMPTY: native.CheckoutBasketIdentity = { signature: null, ready: true };

const park = (): void => rememberHostedOrder(ORDER, { tenantSlug: STORE, basket: RAISED.signature, handoff: true });

describe("@12-apps/payments-frontend/hosted-return under react-native", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    native.hostedOrderStorage.removeItem(native.HOSTED_ORDER_STORAGE_KEY);
    native.setHostedReturnUrl(null);
  });
  afterEach(() => vi.useRealTimers());

  it("publishes every name of the web entry, and the two the browser gives a web host", () => {
    expect(typeof window).toBe("undefined");
    expect(Object.keys(native).sort()).toEqual(
      [...Object.keys(web), "hostedOrderStorage", "setHostedReturnUrl"].sort(),
    );
    expect(Object.keys(PARITY)).toEqual(expect.arrayContaining(["openedWith", "visitStorage"]));
  });

  it("answers that nothing is pending before anything is parked or opened", () => {
    expect(native.hostedCheckoutReturnPending(STORE, RAISED)).toBe(false);
    expect(takeHostedOrder(STORE, RAISED)).toEqual({ verdict: "NONE" });
  });

  it("resumes a parked order for the same basket, once", () => {
    park();

    expect(native.hostedCheckoutReturnPending(STORE, RAISED)).toBe(true);
    expect(takeHostedOrder(STORE, RAISED)).toEqual({ verdict: "RESUME", order: ORDER, step: "status" });
    expect(native.hostedCheckoutReturnPending(STORE, RAISED)).toBe(false);
  });

  it("resumes it for an empty basket, which is what a paid cart becomes", () => {
    park();

    expect(native.hostedCheckoutReturnPending(STORE, EMPTY)).toBe(true);
    expect(takeHostedOrder(STORE, EMPTY)).toMatchObject({ verdict: "RESUME", step: "status" });
  });

  it("asks the server, and resumes nothing, for another basket", () => {
    park();

    expect(native.hostedCheckoutReturnPending(STORE, basketOf("suco"))).toBe(false);
    expect(takeHostedOrder(STORE, basketOf("suco"))).toEqual({ verdict: "ASK", order: ORDER });
  });

  it("leaves another store's order where it is", () => {
    park();

    expect(native.hostedCheckoutReturnPending("padaria", RAISED)).toBe(false);
    expect(takeHostedOrder("padaria", RAISED)).toEqual({ verdict: "NONE" });
    expect(native.hostedCheckoutReturnPending(STORE, RAISED)).toBe(true);
  });

  it("drops an order parked more than thirty minutes ago", () => {
    park();
    vi.advanceTimersByTime(30 * MINUTE);
    expect(native.hostedCheckoutReturnPending(STORE, RAISED)).toBe(true);

    vi.advanceTimersByTime(1);
    expect(native.hostedCheckoutReturnPending(STORE, RAISED)).toBe(false);
    expect(takeHostedOrder(STORE, RAISED)).toEqual({ verdict: "NONE" });
    expect(native.hostedOrderStorage.getItem(native.HOSTED_ORDER_STORAGE_KEY)).toBeNull();
  });

  it("lets the host read the parked order, as it reads sessionStorage on the web", () => {
    park();

    const raw = native.hostedOrderStorage.getItem(native.HOSTED_ORDER_STORAGE_KEY);
    expect(JSON.parse(raw ?? "null")).toMatchObject({ order: ORDER, tenantSlug: STORE, basket: RAISED.signature });
  });

  it.each(["transaction_nsu", "slug", "order_nsu", "payment_intent", "redirect_status"])(
    "recognises a link that carries %s alone",
    (marker) => {
      native.setHostedReturnUrl(`myshop://checkout?${marker}=1`);
      expect(native.hostedCheckoutReturnPending(STORE)).toBe(true);

      native.setHostedReturnUrl(null);
      expect(native.hostedCheckoutReturnPending(STORE)).toBe(false);
    },
  );

  it.each([
    ["no query", "myshop://checkout"],
    ["an unrelated query", "https://shop.example.test/checkout?utm_source=slug&x=order_nsu"],
    ["a marker in the path", "myshop://slug/order_nsu"],
    ["a marker after the hash", "https://shop.example.test/checkout#/pay?slug=1"],
    ["a name that does not decode", "myshop://checkout?%E0%A4%A=1"],
    ["an empty link", ""],
  ])("reads no return in a link with %s", (_what, url) => {
    native.setHostedReturnUrl(url);
    expect(native.hostedCheckoutReturnPending(STORE)).toBe(false);
  });

  it.each([
    "https://shop.example.test/checkout?a=1&order_nsu=o1#top",
    "myshop://checkout?slug",
    "myshop://checkout?order%5Fnsu=o1",
  ])("reads the marker in %s", (url) => {
    native.setHostedReturnUrl(url);
    expect(native.hostedCheckoutReturnPending(STORE)).toBe(true);
  });

  it("lets the parked order decide over the link, as the web does", () => {
    park();
    native.setHostedReturnUrl("myshop://checkout?slug=1");
    expect(native.hostedCheckoutReturnPending("padaria", RAISED)).toBe(false);
  });
});
