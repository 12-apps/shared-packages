import { describe, expect, it } from "vitest";

import { sendSignupTick, withMarketingConsent } from "../tick";
import { refused, transportOf } from "./render";

describe("withMarketingConsent", () => {
  it.each([true, false])("puts the box's state (%s) on the order request, and leaves the request it was given alone", (ticked) => {
    const input = { items: [1] };
    expect(withMarketingConsent(input, ticked)).toEqual({ items: [1], marketingConsent: ticked });
    expect(input).toEqual({ items: [1] });
  });
});

describe("sendSignupTick", () => {
  it.each([
    ["a ticked box", "store-a", true, { tenantSlug: "store-a", ticked: true }],
    ["an unticked box", "store-a", false, { tenantSlug: "store-a", ticked: false }],
    ["a page that names no store", "", false, { ticked: false }],
  ])("sends %s", async (_case, slug, ticked, body) => {
    const { request, transport } = transportOf();
    await sendSignupTick(transport, slug, ticked);
    expect(request.mock.calls).toEqual([["/base/marketing-consents/signup", { method: "PUT", body }]]);
  });

  it("never fails the sign-up", async () => {
    const { transport } = transportOf(() => Promise.reject(refused(500)));
    await expect(sendSignupTick(transport, "store-a", true)).resolves.toBeUndefined();
  });
});
