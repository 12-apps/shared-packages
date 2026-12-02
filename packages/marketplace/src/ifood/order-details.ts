import type {
  MarketplacePaymentMethod,
  NormalizedLineOption,
  NormalizedOrderFee,
  NormalizedPaymentMethod,
  NormalizedPayments,
} from "../core/types";
import { firstCents, firstString, firstTaxId, pick, toCents } from "../core/payload-read";

/**
 * The parts of an iFood order beyond its items' base price (FUT-5803): each
 * item's options, the payment, the fees besides delivery and the buyer's
 * document. Field names follow iFood's order-details guide
 * ("Detalhes do pedido", developer portal); read
 * defensively like the rest of the adapter, so an absent part is absent,
 * never a refused order.
 */

/** A whole, positive count; 1 when absent or nonsense. */
function countOf(source: unknown): number {
  const stated = Number(pick(source, "quantity") ?? 1);
  return Number.isFinite(stated) && stated > 0 ? Math.round(stated) : 1;
}

/**
 * The option's rows, each with `unitPriceCents × quantity` exactly its total,
 * because a host writes the two and must read the stated price back. Kept as
 * stated when they agree. Otherwise the stated total is split over the stated
 * quantity, as Open Delivery's lines are: one row when it divides, else
 * `quantity - 1` at the floor and one carrying the remainder (R$ 10.00 over 3
 * is 2 × 3.33 + 1 × 3.34). The count the kitchen reads never changes.
 */
function priced(quantity: number, unit: number | null, total: number): { quantity: number; unitPriceCents: number; totalCents: number }[] {
  if (unit !== null && unit * quantity === total) return [{ quantity, unitPriceCents: unit, totalCents: total }];
  const floor = Math.floor(total / quantity);
  const remainder = total - floor * quantity;
  if (remainder === 0) return [{ quantity, unitPriceCents: floor, totalCents: total }];
  const last = { quantity: 1, unitPriceCents: floor + remainder, totalCents: floor + remainder };
  return quantity === 1 ? [last] : [{ quantity: quantity - 1, unitPriceCents: floor, totalCents: floor * (quantity - 1) }, last];
}

/** One `items[].options[]` entry as its rows (one, or two when its price splits); none for one with no name and no price. */
function readOption(raw: unknown): NormalizedLineOption[] {
  const quantity = countOf(raw);
  const unit = toCents(pick(raw, "unitPrice"));
  const total = toCents(pick(raw, "price")) ?? (unit ?? 0) * quantity;
  const name = firstString(raw, [["name"], ["externalCode"]]);
  if (name === null && total === 0) return [];
  const option = { externalCode: firstString(raw, [["externalCode"]]), name: name ?? "", groupName: firstString(raw, [["groupName"]]) };
  return priced(quantity, unit, total).map((row) => ({ ...option, ...row }));
}

/** An item's options; undefined when it states none, so a plain line stays as it was. */
export function readIfoodOptions(item: unknown): NormalizedLineOption[] | undefined {
  const raw = pick(item, "options");
  if (!Array.isArray(raw)) return undefined;
  const options = raw.flatMap(readOption);
  return options.length > 0 ? options : undefined;
}

const METHODS: ReadonlySet<string> = new Set<MarketplacePaymentMethod>([
  "CREDIT",
  "DEBIT",
  "MEAL_VOUCHER",
  "FOOD_VOUCHER",
  "PIX",
  "CASH",
  "DIGITAL_WALLET",
]);

/** `type` ONLINE is prepaid and OFFLINE is collected; failing both, the method's own `prepaid` flag. */
function prepaidOf(raw: unknown): boolean | null {
  const type = firstString(raw, [["type"]])?.toUpperCase();
  if (type === "ONLINE") return true;
  if (type === "OFFLINE") return false;
  const flag = pick(raw, "prepaid");
  return typeof flag === "boolean" ? flag : null;
}

/** One `payments.methods[]` entry. A method with no value states 0: the method itself is what the door needs. */
function readMethod(raw: unknown): NormalizedPaymentMethod {
  const stated = firstString(raw, [["method"]])?.toUpperCase() ?? null;
  return {
    method: stated !== null && METHODS.has(stated) ? (stated as MarketplacePaymentMethod) : "OTHER",
    statedMethod: stated,
    prepaid: prepaidOf(raw),
    valueCents: toCents(pick(raw, "value")) ?? 0,
    cardBrand: firstString(raw, [["card", "brand"]]),
    changeForCents: firstCents(raw, [["cash", "changeFor"], ["changeFor"]]),
  };
}

/** `payments`: what is prepaid, what is pending, and each method. Undefined when the order states no payment. */
export function readIfoodPayments(order: unknown): NormalizedPayments | undefined {
  const payments = pick(order, "payments");
  if (typeof payments !== "object" || payments === null) return undefined;
  const methods = pick(payments, "methods");
  return {
    prepaidCents: firstCents(payments, [["prepaid"]]),
    pendingCents: firstCents(payments, [["pending"]]),
    methods: Array.isArray(methods) ? methods.map(readMethod) : [],
  };
}

/** `additionalFees[]`: each with a type and a value. Undefined when unstated; a fee with no value is skipped. */
export function readIfoodAdditionalFees(order: unknown): NormalizedOrderFee[] | undefined {
  const raw = pick(order, "additionalFees");
  if (!Array.isArray(raw)) return undefined;
  return raw.flatMap((fee): NormalizedOrderFee[] => {
    const cents = toCents(pick(fee, "value"));
    if (cents === null) return [];
    const name = firstString(fee, [["description"]]);
    return [{ kind: firstString(fee, [["type"]])?.toUpperCase() ?? "OTHER", cents, ...(name === null ? {} : { name }) }];
  });
}

/** The buyer's CPF or CNPJ, digits only (`documentNumber`, or `document`, text or a number); null when unstated. */
export function readIfoodBuyerDocument(order: unknown): string | null {
  return firstTaxId(order, [["customer", "documentNumber"], ["customer", "document"]]);
}
