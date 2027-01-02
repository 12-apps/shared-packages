/**
 * Which provider collects a subscription cycle by card (FUT-5898), apart from
 * `cycle-collection.ts`, which sits at its size gate.
 */
import { DEFAULT_CURRENCIES } from './currency';
import type { CollectableCycle, CycleCollectionDeps } from './cycle-collection';
import type { ProviderName } from './types';

export const CURRENCY_UNSUPPORTED = Symbol('currency-unsupported');

/**
 * The platform's chain for a cycle that will be marked, read ONCE: the same
 * answer then picks a card's provider, names the mark and is walked (FUT-9789).
 * A copy, so the host changing its own array later changes nothing here.
 * Undefined with no mark, or when `credentials` cannot give the whole chain.
 */
export async function chainToMark(
  { credentials, cycles, merchant }: Pick<CycleCollectionDeps, 'credentials' | 'cycles' | 'merchant'>,
): Promise<readonly ProviderName[] | undefined> {
  const chain = cycles.calls && (await credentials.providerChain?.(merchant));
  return chain && [...chain];
}

/**
 * Who collects this cycle by card: the head of the platform's chain, which an
 * operator switch writes — unless the cycle is in a currency the head does not
 * charge (anything but {@link DEFAULT_CURRENCIES}, which every acquirer here
 * takes), when it is the first provider of the chain that does (a dollar
 * subscription at the platform's Stripe account while reais stay at the head).
 * A gateway without `providerFor` keeps reais at the head and skips any other currency.
 * `chain` is the platform's, when already read ({@link chainToMark}).
 */
export async function cardProviderOf(
  deps: Pick<CycleCollectionDeps, 'credentials' | 'gateway' | 'merchant'>,
  cycle: CollectableCycle,
  chain?: readonly ProviderName[],
): Promise<ProviderName | null | typeof CURRENCY_UNSUPPORTED> {
  const { currency } = cycle.amount;
  const head = chain ? (chain[0] ?? null) : await deps.credentials.defaultProvider(deps.merchant);
  if (!head || DEFAULT_CURRENCIES.includes(currency.toUpperCase())) return head;
  if (chain && deps.gateway.providersFor) {
    return (await deps.gateway.providersFor(deps.merchant, { method: 'CARD', currency, chain }))[0] ?? CURRENCY_UNSUPPORTED;
  }
  // A gateway that cannot say who charges the currency is refused here, as a
  // skip, rather than failing inside the walk on the head.
  if (!deps.gateway.providerFor) return CURRENCY_UNSUPPORTED;
  return (await deps.gateway.providerFor(deps.merchant, currency, 'CARD')) ?? CURRENCY_UNSUPPORTED;
}
