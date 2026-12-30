import { useAccountConsents } from "./account-consents";
import type { ConsentTransport } from "./transport";

/** What the boxes ask of the host about the store and the shopper, from reads the page already made. */
export interface StoreAsk {
  /** The store's name, once known. */
  name: string | undefined;
  /** Does this store ask for marketing consent? False while unknown. */
  gateOn: boolean;
  signedIn: boolean;
}

/**
 * Whether to draw the box at this store: its gate is on and, for a signed-in
 * shopper, they have not consented there already (one read, made only where the
 * gate is on). Asking again for what was given is noise, and an unticked box
 * must not read as a revoke.
 */
export function useConsentAsk(transport: ConsentTransport, tenantSlug: string, { gateOn, signedIn }: StoreAsk): boolean {
  const consents = useAccountConsents(transport, gateOn && signedIn);
  if (!gateOn) return false;
  if (!signedIn) return true;
  if (!consents.data) return false;
  return !consents.data.some((row) => row.tenantSlug === tenantSlug && row.granted);
}
