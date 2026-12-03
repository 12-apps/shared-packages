/**
 * iFood's Negotiation Platform payloads (FUT-6099), as iFood's handshake guide
 * is commonly documented (ESTIMATED: the portal answers 403 to our reader, see
 * ADOPTING §14.3): `HANDSHAKE_DISPUTE` (HSD) opens a dispute and
 * `HANDSHAKE_SETTLEMENT` (HSS) closes it, each naming the order and carrying
 * its facts in `metadata`; money is cents in a string.
 */

export const DISPUTE_ID = "disp-1";

/** An HSD for `orderId`: the buyer asks R$ 14,90 back for a missing drink, by 12:05. */
export function ifoodDispute(orderId: string, overrides: Record<string, unknown> = {}, eventId = `evt-${orderId}-HSD`) {
  return {
    id: eventId,
    code: "HSD",
    fullCode: "HANDSHAKE_DISPUTE",
    merchantId: "merchant-IFOOD",
    orderId,
    createdAt: "2026-11-11T11:55:00.000Z",
    metadata: {
      disputeId: DISPUTE_ID,
      action: "PARTIAL_CANCELLATION",
      handshakeType: "AFTER_DELIVERY_PARTIALLY",
      reason: "Faltou item",
      message: "Veio só 1 Baly, eu pedi 2.",
      createdAt: "2026-11-11T11:55:00.000Z",
      expiresAt: "2026-11-11T12:05:00.000Z",
      timeoutAction: "ACCEPT_CANCELLATION",
      evidences: [{ url: "https://cdn.ifood.com.br/evidence/1.jpg" }, { url: "http://not-https.example/2.jpg" }],
      garnishItems: [{ name: "Baly Energético · Melancia", quantity: 2, amount: { value: "2980", currency: "BRL" } }],
      amount: { value: "1490", currency: "BRL" },
      alternatives: [
        { id: "alt-refund", type: "REFUND", metadata: { maxAmount: { value: "1490", currency: "BRL" } } },
        { id: "alt-time", type: "ADDITIONAL_TIME", metadata: { allowedsAdditionalTimeInMinutes: [10, 20] } },
      ],
      negotiationReasons: [
        { code: "STOCK_CHECKED", description: "Conferimos o estoque" },
        { code: "OTHER", description: "Outro problema" },
      ],
      acceptCancellationReasons: [],
      ...overrides,
    },
  };
}

/** An HSS closing the dispute with `status`. */
export function ifoodSettlement(orderId: string, status: string, eventId = `evt-${orderId}-HSS`) {
  return {
    id: eventId,
    code: "HSS",
    fullCode: "HANDSHAKE_SETTLEMENT",
    merchantId: "merchant-IFOOD",
    orderId,
    createdAt: "2026-11-11T12:10:00.000Z",
    metadata: {
      disputeId: DISPUTE_ID,
      status,
      selectedDisputeAlternative: { type: "REFUND", metadata: { amount: { value: "745", currency: "BRL" } } },
    },
  };
}
