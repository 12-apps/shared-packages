/**
 * Which currencies a provider charges, and which a method can be paid in.
 *
 * A charge's `amount.currency` was carried to every adapter unchecked, so a
 * host pricing anything in a second currency (US dollars) could land it on an
 * acquirer that only settles reais, or ask a Pix QR for dollars. Both are now
 * refused before anything is sent: the walk leaves out the providers that do
 * not declare the currency, and a method that exists in one currency only
 * (Pix, boleto) is refused in any other.
 *
 * Absence of `ProviderCapabilities.currencies` reads as BRL ONLY — the one
 * currency every adapter here was written against — never as "any": an
 * adapter is held to a claim it actually made, like every other capability.
 */
import { UnsupportedOperationError } from './errors';
import type { PaymentMethodKind, ProviderCapabilities, ProviderName } from './types';

/** The capability a provider declares (part of `ProviderCapabilities`). */
export interface CurrencyCapability {
  /**
   * The ISO 4217 currencies this provider charges, upper-case. Absent: BRL
   * only. The charge walk leaves out a provider that does not declare the
   * charge's currency, before anything is sent to it.
   */
  currencies?: readonly string[];
}

/** What an adapter that declares no currencies charges. */
export const DEFAULT_CURRENCIES: readonly string[] = ['BRL'];

/** Methods that only exist in one currency: Pix and boleto are Brazilian rails. */
const METHOD_CURRENCY: Partial<Record<PaymentMethodKind, string>> = { PIX: 'BRL', BOLETO: 'BRL' };

function normal(currency: string | undefined): string {
  // A JavaScript caller with no currency meant the package's historical one.
  return (currency ?? DEFAULT_CURRENCIES[0] ?? 'BRL').trim().toUpperCase();
}

/** The currencies `capabilities` charges, upper-case. */
export function currenciesOf(capabilities: ProviderCapabilities): readonly string[] {
  return (capabilities.currencies ?? DEFAULT_CURRENCIES).map(normal);
}

/** Whether a provider with `capabilities` charges `currency`. */
export function chargesCurrency(capabilities: ProviderCapabilities, currency: string): boolean {
  return currenciesOf(capabilities).includes(normal(currency));
}

/** Whether `method` can be paid in `currency` at all, whoever the provider. */
export function methodTakesCurrency(method: PaymentMethodKind, currency: string): boolean {
  const only = METHOD_CURRENCY[method];
  return only === undefined || only === normal(currency);
}

/** The slice of a provider registry these helpers read. */
interface Registry {
  has(name: string): boolean;
  get(name: string): { capabilities: ProviderCapabilities };
}

/**
 * `chain` without the providers that do not charge `currency`, left out BEFORE
 * a walk: nothing is sent to an acquirer that would settle dollars as reais.
 * A provider the registry does not know stays, as the walk's other filters
 * leave it. A method that exists in one currency only (Pix in dollars), and a
 * chain the currency left empty, are refused as unsupported, never walked.
 */
export function chainInCurrency(
  providers: Registry,
  chain: readonly ProviderName[],
  method: PaymentMethodKind,
  currency: string,
): ProviderName[] {
  // An empty chain is the caller's own refusal to make ("no provider"), not a currency's.
  if (chain.length === 0) return [];
  if (!methodTakesCurrency(method, currency)) {
    throw new UnsupportedOperationError(chain[0] ?? 'none', `${method} in ${currency}`);
  }
  const taking = chain.filter((name) => !providers.has(name) || chargesCurrency(providers.get(name).capabilities, currency));
  if (taking.length === 0) throw new UnsupportedOperationError(chain[0] ?? 'none', `charging ${currency}`);
  return taking;
}

/**
 * The first provider of `chain` that charges `currency` by `method`, or null:
 * what a caller that must pin ONE provider before charging asks
 * (`PaymentsGateway.providerFor`).
 */
export function firstInCurrency(
  providers: Registry,
  chain: readonly ProviderName[],
  method: PaymentMethodKind,
  currency: string,
): ProviderName | null {
  return allInCurrency(providers, chain, method, currency)[0] ?? null;
}

/** Every provider of `chain` that charges `currency` by `method`, in its order. */
export function allInCurrency(
  providers: Registry,
  chain: readonly ProviderName[],
  method: PaymentMethodKind,
  currency: string,
): ProviderName[] {
  if (!methodTakesCurrency(method, currency)) return [];
  return chain.filter((name) => {
    if (!providers.has(name)) return false;
    const { capabilities } = providers.get(name);
    return capabilities.methods.includes(method) && chargesCurrency(capabilities, currency);
  });
}
