/** Invented words for the upgrade's payment step (FUT-9463): no host, no locale. */
import type { UpgradePaymentWords } from "../types";

export const upgradeWords: UpgradePaymentWords = {
  titles: {
    pix: "Pay with Pix",
    "pix-opening": "Pay with Pix",
    "card-running": "Charging the card for Max",
    ok: "Upgrade paid",
    declined: "Card declined",
    expired: "The Pix expired",
  },
  pix: { amount: "$28.11", wait: "Pay by today at 15:42. Max applies as soon as it is in.", qrAlt: "Pix QR", copyCode: "Copy code", copied: "Copied" },
  pixOpening: "Opening the Pix…",
  card: { body: "Charging $28.11 to the card ending 4242.", hint: "This takes a few seconds." },
  ok: { title: "The network is on Max.", description: "$28.11 paid on the card ending 4242.", next: { label: "Next charge", value: "$747.00 on 2027-02-01" } },
  declined: { title: "The card ending 4242 declined $28.11.", description: "The network stays on Pro. Nothing was charged." },
  expired: { title: "The $28.11 Pix expired.", description: "The network stays on Pro. Nothing was charged." },
  actions: { retry: "Try again", changeCard: "Change card", newPix: "New Pix", done: "Done", close: "Close" },
};
