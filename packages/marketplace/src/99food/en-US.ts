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
  refusalReasonLabels: {
    preparing: "The order is being prepared",
    prepared: "The order is ready",
    "courier arrived": "The courier is already at the store",
    "courier taken": "The courier already left with the order",
  },
  refusalWithoutReason: "Refuse without giving a reason",
  refundReasonLabels: {
    430001: "Agreed with the customer: a new delivery",
    430002: "Agreed with the customer: another item instead",
    430003: "The courier already has the order",
    430004: "The courier made a delivery mistake",
    430005: "The customer is mistaken",
    430006: "I want to refund only a part",
    430007: "Customer information is missing",
    430008: "Another reason",
  },
} as const satisfies NinetyNineFoodAdapterCopy;
