import { brLocalNumber } from '../core/customer-schema';
import { CustomerRequirementsError, ProviderRequestError, type ProviderRequestSnapshot } from '../core/errors';
import { isPreSendNetworkError } from '../core/failover';
import { sendableTaxId, unsendableTaxId } from '../core/tax-id';
import { packageRetryAttempts } from '../core/provider-transport';
import { recordedFetch } from '../core/traffic-recorder';
import type { CustomerInfo, CustomerSchema, ResolvedCredentials } from '../core/types';

import { pagbankApiBase } from './pagbank-api-base';

/**
 * PagBank Orders API transport — the bits every call shares, kept apart from
 * the adapter so the adapter reads as pure request/response MAPPING.
 *
 * The one rule this module exists to enforce: a charge POST retries ONLY on a
 * pre-send network error, never on an HTTP response, and always carries
 * `x-idempotency-key`. Retrying anything the server actually answered is how
 * you double-charge a buyer.
 */

export const NAME = 'pagbank';

/**
 * Chosen by the RESOLVED ENVIRONMENT only. There is deliberately no
 * credential-field override: that field is tenant-supplied data, and
 * honouring it would let a store admin point an authenticated, token-bearing
 * request at any origin they like.
 *
 * The hosts themselves are {@link pagbankApiBase}'s; what stays here is the
 * rule about which input is allowed to pick between them.
 */
function apiBaseFor(credentials: ResolvedCredentials): string {
  return pagbankApiBase(credentials.environment);
}

/**
 * PagBank's `customer.tax_id`: "CPF (11 caracteres)" or "CNPJ (14 caracteres)"
 * (criar-pedido). Sent without punctuation, an alphanumeric CNPJ's letters
 * kept and uppercased (FUT-590) — cutting it to its digits sent a 9-digit
 * document that was nobody's.
 */
function taxIdOf(taxId: string | null | undefined): string | undefined {
  // PagBank requires the document; one of no document's length is refused
  // here, never cut to fourteen characters (the gate refuses it first).
  if (unsendableTaxId(taxId)) {
    throw new CustomerRequirementsError(NAME, [{ field: 'taxId', reason: 'INVALID', required: true }]);
  }
  return sendableTaxId(taxId);
}

/** One entry of the order's `customer.phones` array. */
interface PagBankPhone {
  country: string;
  area: string;
  number: string;
  type: 'MOBILE' | 'HOME';
}

/**
 * Split a free-text phone into PagBank's `{country, area, number}` (FUT-488).
 *
 * `customer.phones` is OPTIONAL — contrary to the ticket, `reference/criar-pedido`
 * marks only `customer.tax_id` required. What IS mandatory is conditional: the
 * schema's item requires `["country","area","number"]`, so a partial entry is
 * worse than no entry. Hence all-or-nothing — anything we cannot split into all
 * three parts yields `undefined` and the array is omitted entirely.
 *
 * `type` is sent too (FUT-4073). It was left out once because it appears in
 * PagBank's request examples but not in the schema's item properties, and
 * production refused every checkout that carried a phone with 400 / 40001
 * "`customer.phones[0].type` must not be null" — silently failed over to the
 * next provider. Digit count decides it, which in Brazil is not a guess: a
 * 9-digit local number is a mobile (the leading 9 every mobile has carried
 * since 2016) and an 8-digit one a landline.
 *
 * Brazil-only by construction, which the rest of this checkout already is (CPF,
 * PIX). Length is what disambiguates, and it does so cleanly: a local number is
 * at most 9 digits and a DDD is exactly 2, so 10–11 digits cannot carry a
 * country code and 12–13 must. That keeps DDD 55 (Santa Maria/RS) working
 * rather than being eaten as a duplicate DDI.
 */
function customerPhones(phone: string | null | undefined): PagBankPhone[] | undefined {
  // A leading `+` is an EXPLICIT country code and has to be honoured, not
  // stripped: `+1 415 555 0100` is eleven digits, exactly like a Brazilian
  // mobile, so dropping the `+` first turns a US number into DDD 14. The
  // gate's own reading (`brLocalNumber`), so the two can never disagree.
  const local = brLocalNumber(phone ?? '');
  // 2-digit DDD + an 8-digit landline or 9-digit mobile. Anything else is not
  // a Brazilian phone we can split into all three parts, so nothing is sent.
  if (local === null || local.length < 10 || local.length > 11) return undefined;
  const number = local.slice(2);
  const type = number.length === 9 ? 'MOBILE' : 'HOME';
  return [{ country: '55', area: local.slice(0, 2), number, type }];
}

/**
 * The order's `customer` block, identical for PIX and card.
 *
 * Built in one place because it is one thing: both payloads previously spelled
 * out the same three fields, so `phones` would have had to be added — and kept
 * in step — twice.
 */
export function customerPayload(customer: CustomerInfo) {
  return {
    name: customer.name || undefined,
    email: customer.email || undefined,
    tax_id: taxIdOf(customer.taxId),
    phones: customerPhones(customer.phone),
  };
}

/**
 * What PagBank asks of the buyer (FUT-595), straight from the
 * `reference/criar-pedido` schema: `customer.tax_id` is the ONLY required
 * customer field. `phones` is optional — and conditional when present (all
 * three parts or nothing, see {@link customerPhones}) — and name/e-mail are
 * optional pre-fill, not demands. Declaring name/e-mail required here is
 * exactly the bug this schema replaces: buyers were asked for fields no
 * provider needs while the CPF PagBank refuses without stayed "optional".
 * Lives beside {@link customerPayload}, whose wire behaviour it describes.
 */
export const customerSchema: CustomerSchema = [
  { key: 'name', type: 'NAME', required: false },
  { key: 'email', type: 'EMAIL', required: false },
  { key: 'taxId', type: 'CPF', required: true },
  { key: 'phone', type: 'PHONE', required: false },
];

/**
 * PagBank caps `notification_urls` at 150 chars, so no shared secret goes in
 * the URL — authenticity is verified from the `x-authenticity-token` header
 * instead (see `webhook.verify`).
 */
export function notificationUrls(credentials: ResolvedCredentials): string[] | undefined {
  const url = credentials.fields['notificationUrl'];
  return url ? [url] : undefined;
}

/**
 * Retry only failures PROVEN to predate transmission.
 *
 * The old test here was `error instanceof TypeError`, which is not enough:
 * undici reports a headers/body timeout — where the request DID reach PagBank
 * and only the response was lost — as the same `TypeError: fetch failed` as a
 * refused connection. Retrying that is how a buyer gets billed twice, so the
 * decision keys off the underlying cause code via the shared classifier.
 */
async function withNetworkRetry<T>(run: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  const tries = packageRetryAttempts(attempts);
  for (let attempt = 0; attempt < tries; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      // One attempt (the installed transport retries itself): its failure, at once.
      if (!isPreSendNetworkError(error) || tries === 1) throw error;
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 300 * 2 ** attempt));
    }
  }
  throw lastError;
}

/**
 * What replaces a secret in a captured request. The same literal the (now
 * removed) homologação anexo used, so a pair pasted into a support ticket
 * reads the way PagBank has already seen one from us.
 */
const REDACTED = '***REDACTED***';

/**
 * Keys whose VALUE is the payment instrument itself. `encrypted` is the
 * browser-encrypted PAN blob and `id` under a `card` object is the vault
 * token — either one is enough to charge with, so neither may be written
 * anywhere, redacted in place so the pair still shows the field was sent.
 * A decrypted Apple Pay token (FUT-5370) sends the device card number as
 * `network_token` and its one-time `cryptogram`: both are the instrument too.
 */
const CARD_SECRET_KEYS = new Set(['encrypted', 'network_token', 'cryptogram']);

function redactCard(value: unknown, insideCard = false): unknown {
  if (Array.isArray(value)) return value.map((item) => redactCard(item, insideCard));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, child]) => {
      if (CARD_SECRET_KEYS.has(key) || (insideCard && key === 'id')) return [key, REDACTED];
      return [key, redactCard(child, key === 'card')];
    }),
  );
}

/**
 * The `x-idempotency-key` PagBank accepts. Its PRODUCTION API refuses any key
 * outside `[\w-]+` with `400 40002 must match the pattern "[\w-]+"` — the
 * sandbox takes it — and the checkout keys an attempt as `<order>:<n>`
 * (`attemptIdempotencyKey`), so every live card and Pix order died on its
 * first create (the first live store, 2026-10-26). Mapped here, at the wire, rather
 * than by changing the shared formula: the stored key and every in-flight
 * attempt stay as they are, and the mapping is deterministic, so a retried
 * create still dedupes at PagBank.
 */
export function pagbankIdempotencyKey(key: string): string {
  return key.replace(/[^\w-]/g, '_');
}

/**
 * The request as evidence — redacted, and built ONLY on the failure path.
 * A successful charge's body is noise and a standing PII surface; a refused
 * one is the thing support asks for.
 */
export function snapshotOf(
  url: string,
  init: { method: string; body?: unknown; idempotencyKey?: string; accept?: string },
): ProviderRequestSnapshot {
  return {
    method: init.method,
    url,
    headers: {
      Accept: init.accept ?? JSON_ACCEPT,
      'Content-Type': 'application/json',
      // Never the real token. It is not captured and then hidden — it is
      // never read into the snapshot at all.
      Authorization: `Bearer ${REDACTED}`,
      ...(init.idempotencyKey ? { 'x-idempotency-key': pagbankIdempotencyKey(init.idempotencyKey) } : {}),
    },
    body: init.body === undefined ? undefined : redactCard(init.body),
  };
}

/** The `Accept` every JSON endpoint is sent with. */
const JSON_ACCEPT = 'application/json';

interface PagBankRequestInit {
  method: 'GET' | 'POST';
  body?: unknown;
  /** Sends multipart instead of JSON — the one upload PagBank takes (Apple Pay's `.cer`). */
  form?: FormData;
  idempotencyKey?: string;
  signal?: AbortSignal;
  /**
   * The `Accept` header, `application/json` unless named. PagBank negotiates
   * content strictly: an endpoint that answers a FILE refuses
   * `Accept: application/json` with 406 Not Acceptable (FUT-5196 — the Apple
   * Pay CSR is `application/pkcs10`).
   */
  accept?: string;
}

/**
 * One PagBank call up to a 2xx `Response`: auth, environment routing, the
 * pre-send-only retry, and the typed error (with a redacted snapshot) on any
 * other status. How the body is read is the caller's business.
 */
async function pagbankFetch(
  path: string,
  credentials: ResolvedCredentials,
  init: PagBankRequestInit,
): Promise<Response> {
  const url = `${apiBaseFor(credentials)}${path}`;
  return withNetworkRetry(async () => {
    const res = await recordedFetch(url, {
      method: init.method,
      headers: {
        Accept: init.accept ?? JSON_ACCEPT,
        // A multipart body names its own boundary in the Content-Type fetch sets.
        ...(init.form ? {} : { 'Content-Type': 'application/json' }),
        Authorization: `Bearer ${credentials.fields['token'] ?? ''}`,
        ...(init.idempotencyKey ? { 'x-idempotency-key': pagbankIdempotencyKey(init.idempotencyKey) } : {}),
      },
      body: init.form ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
      ...(init.signal ? { signal: init.signal } : {}),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new ProviderRequestError(
        NAME,
        // The 300-char cap stays on the MESSAGE, which is matched on and shown
        // to people. The untruncated body goes to `body` below — truncation is
        // what made the original HTTP 502 undiagnosable, and the pair is worth
        // nothing if the half that explains it is cut off.
        `PagBank ${res.status} ${res.statusText}: ${text.slice(0, 300)}`,
        {
          httpStatus: res.status,
          retriable: res.status >= 500,
          body: parseJson(text),
          request: snapshotOf(url, init),
        },
      );
    }
    return res;
  });
}

export async function pagbankRequest<T>(
  path: string,
  credentials: ResolvedCredentials,
  init: Omit<PagBankRequestInit, 'accept'>,
): Promise<T> {
  const res = await pagbankFetch(path, credentials, init);
  return (await res.json()) as T;
}

/** A non-JSON answer, as it came off the wire. */
export interface PagBankFile {
  contentType: string | null;
  bytes: Uint8Array;
}

/**
 * A call to an endpoint that answers a FILE rather than JSON (Apple Pay's CSR,
 * FUT-5196). Sent with `Accept: *\/*` — what PagBank's own curl example sends —
 * and read as bytes, so a PEM, a JSON envelope and a DER body all survive for
 * the caller to recognize.
 */
export async function pagbankFileRequest(
  path: string,
  credentials: ResolvedCredentials,
  init: Omit<PagBankRequestInit, 'accept'>,
): Promise<PagBankFile> {
  const res = await pagbankFetch(path, credentials, { ...init, accept: '*/*' });
  return {
    contentType: res.headers?.get?.('content-type') ?? null,
    bytes: new Uint8Array(await res.arrayBuffer()),
  };
}

/** The response as PagBank meant it, falling back to the raw text. */
function parseJson(text: string): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

