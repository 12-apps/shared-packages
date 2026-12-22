import type { MarketplaceOrderCopy, MarketplaceTender } from './order-copy';

/** One method of the order's payment, as the marketplace stated it: the fields the line reads. */
interface StatedMethod {
  method: string;
  cardBrand: string | null;
}

/** The card brands whose names are not their code title-cased (the code comes as "AMERICAN_EXPRESS"). */
const BRAND_NAMES: Readonly<Record<string, string>> = {
  AMEX: 'American Express',
  AMERICAN_EXPRESS: 'American Express',
  DINERS: 'Diners Club',
  DINERS_CLUB: 'Diners Club',
  MASTER: 'Mastercard',
  VR: 'VR',
  VR_BENEFICIOS: 'VR',
  GOOD_CARD: 'GoodCard',
  GOODCARD: 'GoodCard',
};

/**
 * "Visa" from "VISA": a brand reads as a name, not as a code. A brand with a
 * name of its own is spelled from {@link BRAND_NAMES}; any other one is its
 * words title-cased ("BANRICOMPRAS" → "Banricompras", "VERDE_CARD" → "Verde Card").
 */
function brandWord(brand: string | null): string | null {
  const code = brand?.trim().toUpperCase().replace(/[\s-]+/gu, '_') ?? '';
  if (code === '') return null;
  return (
    BRAND_NAMES[code] ??
    code
      .split('_')
      .filter((word) => word !== '')
      .map((word) => `${word.charAt(0)}${word.slice(1).toLowerCase()}`)
      .join(' ')
  );
}

/**
 * A method in the copy's own words, its brand after it; none for a method the
 * copy has no word for (a digital wallet, another): the line then says only
 * where it was paid.
 */
function methodPhrase(stated: StatedMethod, copy: MarketplaceOrderCopy): string | null {
  if (!Object.hasOwn(copy.tenders, stated.method)) return null;
  return [copy.tenders[stated.method as MarketplaceTender], brandWord(stated.cardBrand)].filter((part) => part !== null).join(' · ');
}

/** The methods off the wire; none for anything that is not a payment record (an older server, another order). */
function statedMethods(value: unknown): readonly StatedMethod[] {
  if (typeof value !== 'object' || value === null) return [];
  const { methods } = value as { methods?: unknown };
  return Array.isArray(methods) ? (methods as StatedMethod[]) : [];
}

/**
 * The payment line of an order paid on a marketplace: where, then every method
 * the marketplace stated with its card's brand, the ones it marks as paid at
 * the door too. It never says there is money to collect, and names no change.
 * `null` for an order the marketplace stated no payment for.
 */
export function marketplacePaidLabel(value: unknown, marketplace: string, copy: MarketplaceOrderCopy): string | null {
  const methods = statedMethods(value);
  if (methods.length === 0) return null;
  return [copy.paidOn(marketplace), ...methods.map((stated) => methodPhrase(stated, copy))].filter((part) => part !== null).join(' · ');
}
