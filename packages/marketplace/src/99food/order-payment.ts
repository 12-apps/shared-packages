import type { MarketplacePaymentMethod, NormalizedPayments } from "../core/types";
import { centsAt, codeAt } from "./order-read";

/**
 * How a 99Food order is paid: `pay_channel`, never the legacy `pay_type`.
 *
 * What is still to collect depends on who delivers too. A 99Food delivery is
 * "always already paid", with no change (the homologation page), whatever its
 * channel, a missing one included: its cash is its courier's, not the store's.
 */

interface Channel {
  /** 99Food's name for it; a meal voucher's is its brand. */
  name: string | null;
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
  [257, { name: "Pluxee", method: "MEAL_VOUCHER" }],
  [258, { name: "Ticket", method: "MEAL_VOUCHER" }],
  [259, { name: "VR", method: "MEAL_VOUCHER" }],
  [260, { name: "Alelo", method: "MEAL_VOUCHER" }],
  [261, { name: "NEQUI", method: "DIGITAL_WALLET" }],
  [262, { name: "POS Credit Card", method: "CREDIT", atTheDoor: true }],
  [263, { name: "POS Debit Card", method: "DEBIT", atTheDoor: true }],
  [264, { name: "POS Meal Voucher", method: "MEAL_VOUCHER", atTheDoor: true }],
  [272, { name: "Google Pay", method: "DIGITAL_WALLET" }],
  [273, { name: "Google Pay", method: "DIGITAL_WALLET" }],
  [280, { name: "PIX", method: "PIX" }],
  [283, { name: "BNPL", method: "OTHER" }],
  [901, { name: "Benefit", method: "OTHER" }],
  [910, { name: "Marketing Coupon", method: "OTHER" }],
  [2008, { name: "Marketing", method: "OTHER" }],
]);

/** The channel `code` names. One nobody listed is reported and NOT paid, so a person looks at it instead of an order leaving unpaid. */
function channelOf(code: number | null, onUnknownPayChannel?: (payChannel: number) => void): Channel {
  const known = code === null ? undefined : CHANNELS.get(code);
  if (known) return known;
  if (code !== null) onUnknownPayChannel?.(code);
  return { name: code === null ? null : String(code), method: "OTHER", atTheDoor: true };
}

/**
 * The order's payment. Undefined when it names no channel, unless 99Food
 * delivers it.
 */
export function readPayments(
  order: unknown,
  facts: { totalCents: number; deliveredByPlatform: boolean },
  onUnknownPayChannel?: (payChannel: number) => void,
): NormalizedPayments | undefined {
  const code = codeAt(order, "pay_channel");
  if (code === null && !facts.deliveredByPlatform) return undefined;
  const channel = channelOf(code, onUnknownPayChannel);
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
