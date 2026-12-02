import type {
  MarketplacePaymentMethod,
  NormalizedLineOption,
  NormalizedOrderFee,
  NormalizedPaymentMethod,
  NormalizedPayments,
} from "../core/types";
import { firstCents, firstString, pick, toCents } from "../core/payload-read";

/**
 * The parts of an iFood order beyond its items' base price (FUT-5803): each
 * item's options, the payment, the fees besides delivery and the buyer's
 * document. Field names follow iFood's order-details guide
 * (https://developer.ifood.com.br/en-US/docs/guides/order/details); read
 * defensively like the rest of the adapter, so an absent part is absent,
 * never a refused order.
 */

/** A whole, positive count; 1 when absent or nonsense. */
function countOf(source: unknown): number {
  const stated = Number(pick(source, "quantity") ?? 1);
  return Number.isFinite(stated) && stated > 0 ? Math.round(stated) : 1;
}

/**
 * The option's quantity and unit price, made to multiply to its stated total
 * exactly: a host writes the two and must read the total back. Kept as stated
 * when they agree; the unit re-derived when the total divides by the
 * quantity; otherwise one at the total, so the money stays right.
 */
function priced(quantity: number, unit: number | null, total: number): { quantity: number; unitPriceCents: number } {
  if (unit !== null && unit * quantity === total) return { quantity, unitPriceCents: unit };
  if (total % quantity === 0) return { quantity, unitPriceCents: total / quantity };
  return { quantity: 1, unitPriceCents: total };
}

/** One `items[].options[]` entry, or null for one with no name and no price. */
function readOption(raw: unknown): NormalizedLineOption | null {
  const quantity = countOf(raw);
  const unit = toCents(pick(raw, "unitPrice"));
  const total = toCents(pick(raw, "price")) ?? (unit ?? 0) * quantity;
  const name = firstString(raw, [["name"], ["externalCode"]]);
  if (name === null && total === 0) return null;
  const price = priced(quantity, unit, total);
  return {
    externalCode: firstString(raw, [["externalCode"]]),
    name: name ?? "",
    groupName: firstString(raw, [["groupName"]]),
    quantity: price.quantity,
    unitPriceCents: price.unitPriceCents,
    totalCents: total,
  };
}

/** An item's options; undefined when it states none, so a plain line stays as it was. */
export function readIfoodOptions(item: unknown): NormalizedLineOption[] | undefined {
  const raw = pick(item, "options");
  if (!Array.isArray(raw)) return undefined;
  const options = raw.map(readOption).filter((option): option is NormalizedLineOption => option !== null);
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

/** The buyer's CPF or CNPJ, digits only (`documentNumber`, or `document`); null when unstated. */
export function readIfoodBuyerDocument(order: unknown): string | null {
  const digits = firstString(order, [["customer", "documentNumber"], ["customer", "document"]])?.replace(/\D/g, "");
  return digits ? digits : null;
}
