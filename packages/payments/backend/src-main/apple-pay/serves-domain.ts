import type { ApplePayMerchantIdentity } from './types';

/**
 * Whether the identity may open an Apple Pay session on `domain` — THE domain
 * check (FUT-5370), shared by the merchant validation and the buyer config, so
 * a button is never drawn on a domain whose sheet would be refused. An
 * identity that lists no `domains` serves any domain (Apple is the judge); one
 * that lists them serves only those. The list comes from wherever the port
 * reads it: the platform's `APPLE_PAY_DOMAINS`, or the host's record of the
 * domains Apple registered for a store.
 *
 * Its own module, with no runtime import, so the buyer config (reachable from
 * the root entry) can use it without pulling `node:https` in.
 */
export function servesDomain(identity: Pick<ApplePayMerchantIdentity, 'domains'>, domain: string): boolean {
  if (!identity.domains) return true;
  const wanted = domain.toLowerCase();
  return identity.domains.some((entry) => entry.toLowerCase() === wanted);
}
