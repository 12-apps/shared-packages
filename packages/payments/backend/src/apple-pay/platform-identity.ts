import type { ApplePayPlatformIntegrator, ApplePayRegistrationEnvironment } from './registration';
import type { ApplePayDomainRegistry, ApplePayIdentityPort, ApplePayMerchantIdentity } from './types';
import { servesDomain } from './serves-domain';

/**
 * The platform's Apple Pay identities, read from the deployment's environment
 * (FUT-3757, FUT-5370). A marketplace's sellers have no Apple Developer account
 * of their own, so a per-store certificate has nothing to come from; the sheet
 * still names the store, through `storeName`.
 *
 * TWO identities, chosen by the page's domain:
 *
 * 1. The platform's own Merchant ID, on the platform's own domains
 *    (`APPLE_PAY_DOMAINS`, e.g. `app.paladira.com`):
 *
 *      APPLE_PAY_MERCHANT_ID    Apple's Merchant ID, e.g. `merchant.com.example`
 *      APPLE_PAY_MERCHANT_CERT  PEM merchant identity certificate
 *      APPLE_PAY_MERCHANT_KEY   PEM private key of that certificate
 *      APPLE_PAY_DOMAINS        comma-separated domains verified for the Merchant ID
 *
 * 2. The Payment Platform Integrator, on a store's own domain that Apple
 *    registered through the Web Merchant Registration API — and ONLY there: the
 *    host's `registrations` record says which (never an environment list). The
 *    session's `merchantIdentifier` is the store's
 *    `partnerInternalMerchantIdentifier` (Apple: "this should be the
 *    partnerInternalMerchantIdentifier defined for each registered merchant"),
 *    authenticated with the integrator's identity certificate:
 *
 *      APPLE_PAY_PLATFORM_INTEGRATOR_ID   the Payment Platform Integrator ID (`encryptTo`)
 *      APPLE_PAY_PLATFORM_CERT            PEM Platform Integrator identity certificate
 *      APPLE_PAY_PLATFORM_KEY             PEM private key of that certificate
 *      APPLE_PAY_PLATFORM_ENVIRONMENT     `production` (default) or `sandbox`
 *
 * Read at call time, so a rotated certificate is picked up without a build.
 * A merchant that is not a store, or a store `storeName` does not know,
 * answers `null`.
 */

type Env = Readonly<Record<string, string | undefined>>;

/** Apple caps `displayName` at 64 UTF-8 characters. */
const DISPLAY_NAME_MAX = 64;

/** The platform identity minus the store's name, or null while it is not configured. */
export function platformApplePayIdentity(env: Env): Omit<ApplePayMerchantIdentity, 'displayName'> | null {
  const merchantIdentifier = env.APPLE_PAY_MERCHANT_ID?.trim();
  const certificate = env.APPLE_PAY_MERCHANT_CERT?.trim();
  const privateKey = env.APPLE_PAY_MERCHANT_KEY?.trim();
  if (!merchantIdentifier || !certificate || !privateKey) return null;
  const domains = (env.APPLE_PAY_DOMAINS ?? '')
    .split(',')
    .map((domain) => domain.trim())
    .filter(Boolean);
  return { merchantIdentifier, certificate, privateKey, ...(domains.length > 0 ? { domains } : {}) };
}

/** The Payment Platform Integrator, or null while any of its id, certificate or key is missing. */
export function platformApplePayIntegrator(env: Env): ApplePayPlatformIntegrator | null {
  const integratorId = env.APPLE_PAY_PLATFORM_INTEGRATOR_ID?.trim();
  const certificate = env.APPLE_PAY_PLATFORM_CERT?.trim();
  const privateKey = env.APPLE_PAY_PLATFORM_KEY?.trim();
  if (!integratorId || !certificate || !privateKey) return null;
  const environment: ApplePayRegistrationEnvironment =
    env.APPLE_PAY_PLATFORM_ENVIRONMENT?.trim().toLowerCase() === 'sandbox' ? 'sandbox' : 'production';
  return { integratorId, certificate, privateKey, environment };
}

/**
 * The store's `partnerInternalMerchantIdentifier`: its tenant id, stable for
 * the store's life (a rename changes its slug and name, never its id). The same
 * value registers the store's domains and names it on a payment session.
 */
export function applePayPartnerMerchantId(tenantId: string): string {
  return tenantId;
}

type Platform = Omit<ApplePayMerchantIdentity, 'displayName'>;

/**
 * The identity for a store on `domain`: the platform Merchant ID on its own
 * domains, the integrator identity on a store domain the record says Apple
 * registered. Elsewhere the platform identity when it lists its domains (its
 * `domains` refuse the store domain), else the integrator identity serving only
 * the registered domains — so an unregistered domain is always refused by
 * `servesDomain`, never answered NOT_CONFIGURED. A platform identity with no
 * `APPLE_PAY_DOMAINS` would serve every domain, so next to an integrator it
 * never answers for a store domain. A read that names no domain gets the
 * platform identity, else the integrator one only for a store with a
 * registered domain: nothing registered draws no button.
 */
async function identityOn(
  tenantId: string,
  domain: string | undefined,
  sources: { platform: Platform | null; integrator: ApplePayPlatformIntegrator | null; registrations?: ApplePayDomainRegistry },
): Promise<Platform | null> {
  const { platform, integrator, registrations } = sources;
  if (!integrator || !registrations || answersFor(platform, domain)) return platform;
  const registered = await registrations.registeredDomains(tenantId);
  if (onRegistered(registered, domain)) return storeIdentity(tenantId, integrator, registered);
  if (platform?.domains) return platform;
  return domain ? storeIdentity(tenantId, integrator, registered) : null;
}

/**
 * Whether the platform identity answers before the registry is read: on a read
 * naming no domain, or on a domain its `APPLE_PAY_DOMAINS` lists. Without that
 * list it would serve every domain, so it never answers for a store domain.
 */
function answersFor(platform: Platform | null, domain: string | undefined): boolean {
  if (!platform) return false;
  if (!domain) return true;
  return platform.domains !== undefined && servesDomain(platform, domain);
}

/** Whether the page is on a registered domain; a read naming no domain asks whether any is. */
function onRegistered(registered: readonly string[], domain: string | undefined): boolean {
  return domain ? servesDomain({ domains: [...registered] }, domain) : registered.length > 0;
}

/** The store's identity over the integrator certificate, serving only its registered domains. */
function storeIdentity(tenantId: string, integrator: ApplePayPlatformIntegrator, registered: readonly string[]): Platform {
  return {
    merchantIdentifier: applePayPartnerMerchantId(tenantId),
    certificate: integrator.certificate,
    privateKey: integrator.privateKey,
    domains: [...registered],
  };
}

export function platformApplePayIdentities(options: {
  env: Env;
  /** The store's name on the sheet, or null for an unknown store. */
  storeName(tenantId: string): Promise<string | null>;
  /**
   * The host's record of the store domains Apple registered (FUT-5370).
   * Omitted, store domains are never served (the pre-FUT-5370 behaviour).
   */
  registrations?: ApplePayDomainRegistry;
}): ApplePayIdentityPort {
  return {
    merchantIdentity: async (merchant, context) => {
      if (merchant.kind !== 'TENANT') return null;
      const platform = platformApplePayIdentity(options.env);
      const integrator = options.registrations ? platformApplePayIntegrator(options.env) : null;
      if (!platform && !integrator) return null;
      const name = await options.storeName(merchant.id);
      if (!name) return null;
      const sources = { platform, integrator, registrations: options.registrations };
      const identity = await identityOn(merchant.id, context?.domain, sources);
      return identity ? { ...identity, displayName: [...name].slice(0, DISPLAY_NAME_MAX).join('') } : null;
    },
  };
}
