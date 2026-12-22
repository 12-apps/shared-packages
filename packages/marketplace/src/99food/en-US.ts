import type { NinetyNineFoodAdapterCopy } from "./copy";

/** The 99Food adapter's en-US pack: the same reasons, in English. */
export const NINETY_NINE_FOOD_ADAPTER_COPY_EN_US = {
  reasonLabels: {
    1010: "Item unavailable",
    1020: "Restaurant closed",
    1030: "Too many orders right now",
    1040: "Accident, or no water or power",
    1050: "The customer asked to cancel",
    1060: "No courier available",
    1070: "Menu out of date",
    1071: "Address outside the delivery area",
    1072: "Risk area",
    1073: "Scam or prank customer",
    1074: "Fees or promotions",
    1080: "Another reason",
  },
  missingStreetNumber: "no number",
} as const satisfies NinetyNineFoodAdapterCopy;
