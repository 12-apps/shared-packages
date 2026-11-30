/**
 * Which provider collects a subscription cycle by card (FUT-5898), apart from
 * `cycle-collection.ts`, which sits at its size gate.
 */
import { DEFAULT_CURRENCIES } from './currency';
import type { CollectableCycle, CycleCollectionDeps } from './cycle-collection';
import type { ProviderName } from './types';

export const CURRENCY_UNSUPPORTED = Symbol('currency-unsupported');

/**
 * Who collects this cycle by card: the head of the platform's chain, which an
 * operator switch writes — unless the cycle is in a currency the head does not
 * charge (anything but {@link DEFAULT_CURRENCIES}, which every acquirer here
 * takes), when it is the first provider of the chain that does (a dollar
 * subscription at the platform's Stripe account while reais stay at the head).
 * A gateway without `providerFor` is answered as before, by the head alone.
 */
export async function cardProviderOf(
  deps: Pick<CycleCollectionDeps, 'credentials' | 'gateway' | 'merchant'>,
  cycle: CollectableCycle,
): Promise<ProviderName | null | typeof CURRENCY_UNSUPPORTED> {
  const head = await deps.credentials.defaultProvider(deps.merchant);
  if (!head || !deps.gateway.providerFor || DEFAULT_CURRENCIES.includes(cycle.amount.currency.toUpperCase())) return head;
  return (await deps.gateway.providerFor(deps.merchant, cycle.amount.currency, 'CARD')) ?? CURRENCY_UNSUPPORTED;
}
