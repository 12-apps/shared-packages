import type { MarketplacePaymentMethod, NormalizedPayments } from "../core/types";
import { centsAt, codeAt } from "./order-read";

/**
 * How a 99Food order is paid: `pay_channel`, never the legacy `pay_type`.
 *
 * What is still to collect depends on who delivers too. 99Food settles a
 * platform delivery in cash too (the homologation page: "always
 * already paid", with no change), so its cash is its courier's, not the store's.
 */

interface Channel {
  /** 99Food's own name for it. */
  name: string;
  method: MarketplacePaymentMethod;
  /** Collected by whoever hands the order over. */
  atTheDoor?: true;
}

/** The channels the order detail's page lists (its `pay_channel` row). */
const CHANNELS: ReadonlyMap<number, Channel> = new Map([
  [110, { name: "Coupon", method: "OTHER" }],
  [120, { name: "99Food Wallet", method: "DIGITAL_WALLET" }],
  // One code for both cards, so neither is claimed.
  [150, { name: "Credit Card/Debit Card", method: "OTHER" }],
  [153, { name: "Cash", method: "CASH", atTheDoor: true }],
  [154, { name: "POS", method: "OTHER", atTheDoor: true }],
  [167, { name: "Preauth", method: "OTHER" }],
  [182, { name: "PayPay", method: "DIGITAL_WALLET" }],
  [184, { name: "PayPay", method: "DIGITAL_WALLET" }],
  [190, { name: "99Pay", method: "DIGITAL_WALLET" }],
  [212, { name: "PIX", method: "PIX" }],
  [219, { name: "99Food Cuenta", method: "DIGITAL_WALLET" }],
  [229, { name: "NuPay", method: "DIGITAL_WALLET" }],
  [234, { name: "Apple Pay", method: "DIGITAL_WALLET" }],
  [235, { name: "Apple Pay", method: "DIGITAL_WALLET" }],
  [257, { name: "Vale Refeição Pluxee", method: "MEAL_VOUCHER" }],
  [258, { name: "Vale Refeição Ticket", method: "MEAL_VOUCHER" }],
  [259, { name: "Vale Refeição VR", method: "MEAL_VOUCHER" }],
  [260, { name: "Vale Refeição Alelo", method: "MEAL_VOUCHER" }],
  [261, { name: "NEQUI", method: "DIGITAL_WALLET" }],
  [262, { name: "POS Credit Card", method: "CREDIT", atTheDoor: true }],
  [263, { name: "POS Debit Card", method: "DEBIT", atTheDoor: true }],
  [264, { name: "POS Vale Refeição", method: "MEAL_VOUCHER", atTheDoor: true }],
  [272, { name: "Google Pay", method: "DIGITAL_WALLET" }],
  [273, { name: "Google Pay", method: "DIGITAL_WALLET" }],
  [280, { name: "PIX", method: "PIX" }],
  [283, { name: "BNPL", method: "OTHER" }],
  [901, { name: "Benefit", method: "OTHER" }],
  [910, { name: "Marketing Coupon", method: "OTHER" }],
  [2008, { name: "Marketing", method: "OTHER" }],
]);

/**
 * The order's payment, or undefined when it names no channel. A channel
 * nobody listed is reported and reads as NOT paid: a person looks at it,
 * instead of an order leaving unpaid.
 */
export function readPayments(
  order: unknown,
  facts: { totalCents: number; deliveredByPlatform: boolean },
  onUnknownPayChannel?: (payChannel: number) => void,
): NormalizedPayments | undefined {
  const code = codeAt(order, "pay_channel");
  if (code === null) return undefined;
  const channel = CHANNELS.get(code);
  if (!channel) {
    onUnknownPayChannel?.(code);
    return paidAtOnce({ name: String(code), method: "OTHER" }, facts.totalCents, false, null);
  }
  const prepaid = facts.deliveredByPlatform || !channel.atTheDoor;
  const change = !prepaid && channel.method === "CASH" ? centsAt(order, "change_for") : null;
  return paidAtOnce(channel, facts.totalCents, prepaid, change);
}

/** The whole total by one method: 99Food states one channel per order. */
function paidAtOnce(channel: Channel, totalCents: number, prepaid: boolean, change: number | null): NormalizedPayments {
  return {
    prepaidCents: prepaid ? totalCents : 0,
    pendingCents: prepaid ? 0 : totalCents,
    methods: [
      {
        method: channel.method,
        statedMethod: channel.name,
        prepaid,
        valueCents: totalCents,
        cardBrand: null,
        changeForCents: change || null,
      },
    ],
  };
}
