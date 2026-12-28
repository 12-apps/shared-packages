/**
 * The words the 99Food adapter needs from its host, and nothing else.
 *
 * Required and defaultless, like every copy port in this repo: the adapter
 * ships no language of its own. Two packs sit beside it (`./pt-BR`,
 * `./en-US`); a host passes one by hand, or its own.
 */

/**
 * The codes a store may cancel with: 99Food's `reason_id`s, as text. The first
 * is the one a host preselects, and the one sent when the store names none:
 * "too many orders", which is true of any order, unlike the item's (1010).
 * 1060, 1071 and 1072 are of the store's own delivery alone (`./orders.ts`).
 */
export const NINETY_NINE_FOOD_REASON_CODES = [
  "1030",
  "1010",
  "1020",
  "1040",
  "1050",
  "1060",
  "1070",
  "1071",
  "1072",
  "1073",
  "1074",
  "1080",
] as const;

export type NinetyNineFoodReasonCode = (typeof NINETY_NINE_FOOD_REASON_CODES)[number];

/** The one reason that means "an item is unavailable". */
export const NINETY_NINE_FOOD_ITEM_UNAVAILABLE: NinetyNineFoodReasonCode = "1010";

/** The reasons 99Food's docs list for refusing a customer's request to cancel, in 99Food's own text. */
export type NinetyNineFoodRefusalReason = "preparing" | "prepared" | "courier arrived" | "courier taken";

/** The reasons 99Food's docs list for refusing a customer's request for a refund: its `base_reason_id`s. */
export type NinetyNineFoodRefundReason = "430001" | "430002" | "430003" | "430004" | "430005" | "430006" | "430007" | "430008";

export interface NinetyNineFoodAdapterCopy {
  /** One label per reason code. Sent as the request's `reason` text when the store wrote none. */
  reasonLabels: Readonly<Record<NinetyNineFoodReasonCode, string>>;
  /** What an address with no street number says instead. */
  missingStreetNumber: string;
  /** The reasons 99Food takes when the store refuses a customer's request to cancel. One it adds later is shown as sent. */
  refusalReasonLabels: Readonly<Record<NinetyNineFoodRefusalReason, string>>;
  /** The one reason offered when 99Food lists none: the store still refuses. */
  refusalWithoutReason: string;
  /** The reasons 99Food takes when the store refuses a customer's request for a refund. One it adds later is shown as sent. */
  refundReasonLabels: Readonly<Record<NinetyNineFoodRefundReason, string>>;
}
