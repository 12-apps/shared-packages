import { describe, expect, it } from "vitest";

import { SPEC_ORDER_ID, specEvent } from "../../99food/__tests__/fixtures";
import { normalizeOpenDeliveryEventAs } from "../normalize";

/** Open Delivery's webhook `Event`, read as the standard states it, for the adapters that take it (Keeta). */

const PROVIDER = "KEETA";
const normalizeEvent = (payload: unknown) => normalizeOpenDeliveryEventAs(PROVIDER, payload);

describe("normalizeOpenDeliveryEventAs", () => {
  it("[P1] turns CREATED into an order to fetch: the event carries no body", () => {
    expect(normalizeEvent(specEvent("CREATED"))).toEqual({
      provider: PROVIDER,
      eventId: `evt-${SPEC_ORDER_ID}-CREATED`,
      eventType: "CREATED",
      externalMerchantId: null,
      externalOrderId: SPEC_ORDER_ID,
      order: null,
      orderToFetch: true,
      cancelled: false,
      cancellationOutcome: null,
    });
  });

  it("reads CANCELLED as a confirmed cancellation and CANCELLATION_REQUEST_DENIED as the request refused", () => {
    expect(normalizeEvent(specEvent("CANCELLED"))).toMatchObject({
      cancelled: true,
      cancellationOutcome: "CONFIRMED",
      orderToFetch: false,
    });
    expect(normalizeEvent(specEvent("CANCELLATION_REQUEST_DENIED"))).toMatchObject({
      cancelled: false,
      cancellationOutcome: "FAILED",
    });
  });

  it("acts on nothing for the rest of the stream: CONFIRMED, CANCELLATION_REQUESTED, the consumer's handshake", () => {
    for (const type of ["CONFIRMED", "CANCELLATION_REQUESTED", "ORDER_CANCELLATION_REQUEST", "DISPATCHED", "CONCLUDED"]) {
      expect(normalizeEvent(specEvent(type))).toMatchObject({
        eventType: type,
        order: null,
        orderToFetch: false,
        cancelled: false,
        cancellationOutcome: null,
      });
    }
  });

  it("refuses only an event with no order id, and derives a stable event id when it has none", () => {
    expect(normalizeEvent({ eventType: "CREATED" })).toBeNull();
    expect(normalizeEvent({ ...specEvent("CREATED"), eventId: undefined })?.eventId).toBe(`${SPEC_ORDER_ID}:CREATED`);
  });
});
