import { PaymentsError } from '../core/errors';
import { observedExchange, recordPaymentExchanges, type PaymentsIntegrationLogSource } from '../core/exchange-log';
import { causeCode, isRequestTimeout } from '../core/failover';
import type { ProviderTransport } from '../providers/http';
import { identityProblem, mtlsTransport, type ClientIdentity } from '../providers/mtls';

import { applePayDomain } from './validate';

/**
 * Apple Pay Web Merchant Registration API (FUT-5370) — the PLATFORM INTEGRATOR
 * registers each store's own domains with Apple, so no store domain is ever
 * added by hand in the Apple Developer portal.
 *
 * Apple, "Apple Pay Web Merchant Registration API":
 * https://developer.apple.com/documentation/applepaywebmerchantregistrationapi
 *
 * - `POST /paymentservices/registerMerchant` `{ domainNames, encryptTo,
 *   partnerInternalMerchantIdentifier, partnerMerchantName, merchantUrl? }` —
 *   200 with no body. Additive: "You can register domains in multiple requests."
 * - `POST /paymentservices/unregisterMerchant` `{ domainNames,
 *   partnerInternalMerchantIdentifier, reason }` — a subset leaves the merchant
 *   registered; the last domain deletes the registration.
 *
 * Both calls are authenticated at the TLS layer with the PAYMENT PLATFORM
 * INTEGRATOR identity certificate, never a store's. Server-only (`node:https`
 * through `providers/mtls.ts`), like the rest of this subpath.
 */

/** Production and sandbox hosts of the registration API (the same gateway Apple validates sessions on). */
export const APPLE_PAY_REGISTRATION_HOSTS = {
  production: 'https://apple-pay-gateway.apple.com',
  sandbox: 'https://apple-pay-gateway-cert.apple.com',
} as const;

export type ApplePayRegistrationEnvironment = keyof typeof APPLE_PAY_REGISTRATION_HOSTS;

/** The platform integrator's identity: its id and the identity certificate that authenticates every call. */
export interface ApplePayPlatformIntegrator {
  /** The Payment Platform Integrator ID — `encryptTo` on every registration. */
  integratorId: string;
  /** PEM Platform Integrator identity certificate (leaf, optionally followed by its chain). */
  certificate: string;
  /** PEM private key of that certificate. */
  privateKey: string;
  environment: ApplePayRegistrationEnvironment;
}

/**
 * Why a registration call failed, as a stable machine code:
 *
 * - `INVALID_REQUEST`   — refused before sending: no domain, a bad domain, a bad identifier
 * - `IDENTITY_UNUSABLE` — the integrator certificate/key is unreadable, mismatched or expired
 * - `TIMEOUT`           — Apple did not answer in time
 * - `UNREACHABLE`       — the call failed before any answer (DNS, TLS, reset)
 * - `REJECTED`          — Apple answered 4xx: the request is final until something changes (a domain not verified, 417 not registered)
 * - `UPSTREAM_ERROR`    — Apple answered 5xx: worth trying again
 */
export type ApplePayRegistrationFailureCode =
  | 'INVALID_REQUEST'
  | 'IDENTITY_UNUSABLE'
  | 'TIMEOUT'
  | 'UNREACHABLE'
  | 'REJECTED'
  | 'UPSTREAM_ERROR';

/**
 * A failed registration call. `detail` is Apple's own answer (status and the
 * first 500 characters of its body) for the operator's screen: it names a
 * domain or a reason, never secret material. `retryable` says whether the same
 * call can succeed later without anything changing on our side.
 */
export class ApplePayRegistrationError extends PaymentsError {
  constructor(
    readonly code: ApplePayRegistrationFailureCode,
    message: string,
    readonly httpStatus?: number,
    readonly detail?: string,
  ) {
    super('ApplePayRegistrationError', message);
  }

  get retryable(): boolean {
    return this.code === 'TIMEOUT' || this.code === 'UNREACHABLE' || this.code === 'UPSTREAM_ERROR';
  }
}

export interface ApplePayRegisterInput {
  /** Stable per store (the host passes its tenant id); also the store's `merchantIdentifier` on a payment session. */
  partnerInternalMerchantIdentifier: string;
  /** The store's name. */
  partnerMerchantName: string;
  /** The domains to add, bare FQDNs. Apple allows 99 per merchant. */
  domainNames: readonly string[];
  /** The store's URL, optional on Apple's side. */
  merchantUrl?: string;
}

export interface ApplePayUnregisterInput {
  partnerInternalMerchantIdentifier: string;
  domainNames: readonly string[];
  /** A short, human-readable cause (Apple requires one, 1024 characters at most). */
  reason: string;
}

export interface ApplePayRegistrationClient {
  registerMerchant(input: ApplePayRegisterInput): Promise<void>;
  unregisterMerchant(input: ApplePayUnregisterInput): Promise<void>;
}

export interface ApplePayRegistrationDeps {
  /** Per-call deadline; 15 s by default (a job, not a buyer, is waiting). */
  timeoutMs?: number;
  /** The wire, for tests. Defaults to `mtlsTransport` with the integrator certificate. */
  transport?: (identity: ClientIdentity) => ProviderTransport;
  /** The recorder (FUT-572): calls are recorded as `apple-pay.register-merchant` / `apple-pay.unregister-merchant`. */
  integrationLog?: PaymentsIntegrationLogSource;
  /** The store the call is for, for the integration log. */
  tenantId?: (partnerInternalMerchantIdentifier: string) => string | null;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_DOMAINS = 99;
/** Apple's documented character set and length for `partnerInternalMerchantIdentifier`. */
const PARTNER_ID = /^[a-zA-Z0-9~\-_+&@$!|,.;]{3,1024}$/;
const DETAIL_MAX = 500;

function fail(code: ApplePayRegistrationFailureCode, message: string, httpStatus?: number, detail?: string): never {
  throw new ApplePayRegistrationError(code, message, httpStatus, detail);
}

/** The domains, lower-cased and de-duplicated, or a refusal naming the first bad one. */
function domainsOf(raw: readonly string[]): string[] {
  const domains = [...new Set(raw.map((entry) => applePayDomain(entry) ?? ''))];
  if (domains.length === 0) fail('INVALID_REQUEST', 'No domain to send');
  if (domains.includes('')) fail('INVALID_REQUEST', 'A domain is not a fully qualified domain name');
  if (domains.length > MAX_DOMAINS) fail('INVALID_REQUEST', `Apple takes at most ${MAX_DOMAINS} domains per merchant`);
  return domains;
}

function partnerIdOf(raw: string): string {
  if (!PARTNER_ID.test(raw)) fail('INVALID_REQUEST', 'partnerInternalMerchantIdentifier is outside Apple\'s character set or length');
  return raw;
}

function isTimeout(error: unknown): boolean {
  return causeCode(error) === 'ETIMEDOUT' || isRequestTimeout(error);
}

/** Apple's answer body, shortened, for the operator. Never echoed into a buyer response. */
async function detailOf(response: Response): Promise<string> {
  const text = await response.text().catch(() => '');
  return `HTTP ${response.status}${text ? `: ${text.slice(0, DETAIL_MAX)}` : ''}`;
}

/**
 * POST the JSON body under one deadline; the request is ABORTED on the
 * deadline (as the merchant validation does), and every rejection is typed.
 */
async function sendWithin(wire: ProviderTransport, url: string, body: Record<string, unknown>, timeoutMs: number, operation: string): Promise<Response> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new ApplePayRegistrationError('TIMEOUT', `No answer from Apple in ${timeoutMs} ms`));
    }, timeoutMs);
  });
  const init = { method: 'POST' as const, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal };
  try {
    return await Promise.race([wire(url, init), deadline]);
  } catch (error) {
    if (error instanceof ApplePayRegistrationError) throw error;
    if (isTimeout(error) || controller.signal.aborted) fail('TIMEOUT', 'No answer from Apple in time');
    return fail('UNREACHABLE', `${operation} could not reach Apple`);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The client for ONE platform integrator. Construct it per call: the
 * certificate is read from the host's configuration each time, so a rotation
 * is picked up without a restart.
 */
export function createApplePayRegistrationClient(
  integrator: ApplePayPlatformIntegrator,
  deps: ApplePayRegistrationDeps = {},
): ApplePayRegistrationClient {
  const client: ClientIdentity = { cert: integrator.certificate, key: integrator.privateKey };
  const base = APPLE_PAY_REGISTRATION_HOSTS[integrator.environment];
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  function transport(): ProviderTransport {
    const problem = identityProblem(client);
    if (problem) fail('IDENTITY_UNUSABLE', `The platform integrator identity certificate is unusable (${problem})`);
    if (!deps.transport) return mtlsTransport(client);
    const injected = deps.transport(client);
    return (url, init) => observedExchange(url, init, () => injected(url, init));
  }

  async function post(path: string, body: Record<string, unknown>, operation: string, partnerId: string): Promise<void> {
    const wire = transport();
    const response = await recordPaymentExchanges(deps.integrationLog, () => sendWithin(wire, `${base}${path}`, body, timeoutMs, operation), {
      integration: 'apple-pay',
      operation,
      tenantId: deps.tenantId?.(partnerId) ?? null,
    });
    if (response.ok) return;
    const detail = await detailOf(response);
    const code = response.status >= 500 ? 'UPSTREAM_ERROR' : 'REJECTED';
    fail(code, `Apple refused ${operation} with HTTP ${response.status}`, response.status, detail);
  }

  return {
    async registerMerchant(input) {
      const partnerId = partnerIdOf(input.partnerInternalMerchantIdentifier);
      const name = input.partnerMerchantName.trim().slice(0, 1024);
      if (!name) fail('INVALID_REQUEST', 'partnerMerchantName is empty');
      await post(
        '/paymentservices/registerMerchant',
        {
          domainNames: domainsOf(input.domainNames),
          encryptTo: integrator.integratorId,
          partnerInternalMerchantIdentifier: partnerId,
          partnerMerchantName: name,
          ...(input.merchantUrl ? { merchantUrl: input.merchantUrl } : {}),
        },
        'apple-pay.register-merchant',
        partnerId,
      );
    },
    async unregisterMerchant(input) {
      const partnerId = partnerIdOf(input.partnerInternalMerchantIdentifier);
      const reason = input.reason.trim().slice(0, 1024);
      if (!reason) fail('INVALID_REQUEST', 'An unregistration needs a reason');
      await post(
        '/paymentservices/unregisterMerchant',
        { domainNames: domainsOf(input.domainNames), partnerInternalMerchantIdentifier: partnerId, reason },
        'apple-pay.unregister-merchant',
        partnerId,
      );
    },
  };
}
