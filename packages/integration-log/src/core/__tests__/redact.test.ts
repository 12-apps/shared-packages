import { describe, expect, it } from 'vitest';

import type { IntegrationLogSink } from '../ports';
import { createIntegrationRecorder } from '../recorder';
import type { RedactionRules } from '../redact';
import { createRedactor, normalizeKey, redactionMarker } from '../redact';
import type { AttemptInput, IntegrationAttempt } from '../types';
import { REDACTION_FIXTURES } from './redact-fixtures';

/** Every leaked secret: the values of `secrets` found anywhere in what a sink got. */
function leaks(record: IntegrationAttempt, secrets: readonly string[]): string[] {
  const serialized = JSON.stringify(record);
  return secrets.filter((secret) => serialized.includes(secret) || serialized.includes(JSON.stringify(secret).slice(1, -1)));
}

/**
 * The recorder's clock, pinned. `leaks` searches the whole serialized record, and the recorder
 * stamps `expiresAt` from its clock: on the wall clock, a record written at millisecond .314
 * serializes `…22.314Z` and the Stripe CVC '314' reads as leaked (likewise '123' and '737').
 */
const RECORDED_AT = new Date('2026-12-03T10:00:00.000Z');

/** Run one input through a real recorder and return what the sink received. */
async function recorded(input: AttemptInput, redaction?: RedactionRules): Promise<IntegrationAttempt> {
  const received: IntegrationAttempt[] = [];
  const sink: IntegrationLogSink = { name: 'capture', write: (record) => void received.push(record) };
  const recorder = createIntegrationRecorder({
    sinks: [sink],
    redaction,
    generateId: () => 'att-1',
    clock: () => RECORDED_AT,
  });
  recorder.record(input);
  await recorder.flush();
  const [record] = received;
  if (!record) throw new Error(`nothing recorded: ${JSON.stringify(recorder.stats())}`);
  return record;
}

describe('provider fixtures come out clean', () => {
  it.each(REDACTION_FIXTURES.map((fixture) => [fixture.name, fixture] as const))('%s', async (_name, fixture) => {
    const record = await recorded(fixture.input);
    expect(leaks(record, fixture.secrets)).toEqual([]);
  });

  it('keeps what a diagnosis needs: ids, amounts, statuses, the card brand and last four', async () => {
    const [pagbank, , stripe] = REDACTION_FIXTURES;
    const pagbankRecord = await recorded(pagbank!.input);
    const request = pagbankRecord.request?.body as {
      reference_id: string;
      charges: { amount: { value: number }; payment_method: { card: Record<string, unknown> } }[];
    };
    expect(request.reference_id).toBe('ref-2026-0001');
    expect(request.charges[0]?.amount.value).toBe(1500);
    expect(request.charges[0]?.payment_method.card.number).toBe('[redacted:card:len=16:last4=1111]');
    expect(request.charges[0]?.payment_method.card.security_code).toBe('[redacted:secret:len=3]');
    expect(pagbankRecord.request?.headers?.['x-idempotency-key']).toBe('idem-7f3a');
    const response = pagbankRecord.response?.body as { charges: { status: string; payment_method: { card: Record<string, unknown> } }[] };
    expect(response.charges[0]?.status).toBe('PAID');
    expect(response.charges[0]?.payment_method.card.brand).toBe('visa');
    expect(response.charges[0]?.payment_method.card.last_digits).toBe('1111');

    const stripeRecord = await recorded(stripe!.input);
    const form = stripeRecord.request?.body as Record<string, string>;
    expect(form.amount).toBe('2000');
    expect(form['payment_method_data[card][number]']).toBe('[redacted:card:len=16:last4=4242]');
    expect(stripeRecord.error).toMatchObject({ class: 'StripeCardError', code: 'card_declined' });
    expect(stripeRecord.request?.url).toContain('https://api.stripe.com/v1/payment_intents?expand[]=latest_charge&key=');
  });
});

describe('the leak check has teeth', () => {
  const unredacted: AttemptInput = {
    integration: 'acme-pay',
    operation: 'merchant.sync',
    direction: 'outbound',
    startedAt: new Date('2026-12-03T10:00:00.000Z'),
    durationMs: 5,
    outcome: 'ok',
    request: { body: { merchant_hush: 'quiet-words-only' } },
  };

  it('a secret under a key no rule names IS found by the check — the suite fails on a deliberately unredacted field', async () => {
    const record = await recorded(unredacted);
    expect(leaks(record, ['quiet-words-only'])).toEqual(['quiet-words-only']);
  });

  it('a caller rule for that key removes it', async () => {
    const record = await recorded(unredacted, { keys: ['merchant_hush'] });
    expect(leaks(record, ['quiet-words-only'])).toEqual([]);
    expect(record.request?.body).toEqual({ merchant_hush: '[redacted:secret:len=16]' });
  });
});

describe('property: no generated secret survives, whatever its key and depth', () => {
  const credentialKeys = [
    'Authorization', 'access_token', 'refreshToken', 'id_token', 'api_key', 'X-Api-Key', 'client_secret',
    'password', 'webhookSecret', 'private_key', 'cvv', 'securityCode', 'cpf', 'cnpj', 'tax_id', 'email',
    'phone', 'cardNumber', 'pan', 'session', 'cookie', 'otp', 'pin', 'signature', 'credentials',
  ];
  const benignKeys = ['data', 'payload', 'attributes', 'items', 'meta', 'details'];

  /** Deterministic, so a failure reproduces: a distinct value per (run, slot). */
  const secretOf = (run: number, slot: number) =>
    `S${((run * 7919 + slot * 104_729) % 999_983).toString(36)}q${'z'.repeat((run + slot) % 17)}`;
  const keyOf = (run: number, slot: number) => credentialKeys[(run * 31 + slot * 17) % credentialKeys.length]!;

  function payloadFor(run: number): { body: Record<string, unknown>; secrets: string[] } {
    const levels = Array.from({ length: 1 + (run % 5) }, (_unused, level) => level);
    const secrets = levels.map((level) => secretOf(run, level));
    const body = levels.reduce<Record<string, unknown>>(
      (inner, level) => ({ [benignKeys[level % benignKeys.length]!]: { ...inner, [keyOf(run, level)]: secrets[level] } }),
      { amount: run * 13 },
    );
    return { body, secrets };
  }

  it('holds for 300 generated payloads', async () => {
    for (let run = 0; run < 300; run += 1) {
      const { body, secrets } = payloadFor(run);
      const headerKey = keyOf(run, 99);
      const headerSecret = secretOf(run, 99);
      const record = await recorded({
        integration: 'gen',
        operation: 'op',
        direction: 'outbound',
        startedAt: new Date(0),
        durationMs: 1,
        outcome: run % 2 === 0 ? 'ok' : 'failure',
        request: {
          url: `https://gen.test/x?${encodeURIComponent(headerKey)}=${headerSecret}`,
          headers: { [headerKey]: headerSecret },
          body: run % 3 === 0 ? JSON.stringify(body) : body,
        },
      });
      expect(leaks(record, [...secrets, headerSecret]), `run ${run}: ${JSON.stringify(record.request)}`).toEqual([]);
    }
  });
});

describe('property (N13): key VARIANTS no list spells, in every shape a key travels in', () => {
  /** Credential names as words; none of these spellings is in a rule list as such. */
  const words: readonly (readonly string[])[] = [
    ['api', 'key'], ['client', 'secret'], ['merchant', 'key'], ['card', 'pin'], ['x', 'auth'], ['access', 'token'],
    ['refresh', 'token'], ['user', 'password'], ['webhook', 'signature'], ['private', 'key'], ['subscription', 'key'],
    ['pass', 'phrase'], ['security', 'code'], ['partner', 'key'], ['db', 'pwd'], ['basic', 'auth'], ['login', 'pass'],
    ['app', 'secret', 'value'], ['signing', 'key'], ['session', 'token'], ['tax', 'id'], ['customer', 'email'],
  ];
  const casings: readonly ((word: string, index: number) => string)[] = [
    (word) => word,
    (word) => word.toUpperCase(),
    (word, index) => (index === 0 ? word : word[0]!.toUpperCase() + word.slice(1)),
    (word) => word[0]!.toUpperCase() + word.slice(1),
  ];
  const separators = ['_', '-', '.', ''];
  const prefixes = ['', 'x-', 'provider_', 'Ext'];

  function keyVariant(run: number): string {
    const parts = words[run % words.length]!.map(casings[(run >> 2) % casings.length]!);
    return `${prefixes[(run >> 4) % prefixes.length]}${parts.join(separators[(run >> 1) % separators.length])}`;
  }

  /** A value no value pattern matches on its own: only the key can catch it. */
  const secretOf = (run: number) => `v${(run * 7919).toString(36)}q${'z'.repeat(run % 9)}`;

  const shapes: readonly (readonly [string, (key: string, secret: string) => Partial<AttemptInput>])[] = [
    ['JSON body', (key, secret) => ({ request: { body: { data: { [key]: secret } } } })],
    ['JSON text body', (key, secret) => ({ request: { body: JSON.stringify({ items: [{ [key]: secret }] }) } })],
    ['form body', (key, secret) => ({ request: { body: `amount=1&${key}=${secret}&note=a b` } })],
    ['query', (key, secret) => ({ request: { url: `https://gen.test/x?a=1&${encodeURIComponent(key)}=${secret}` } })],
    ['header', (key, secret) => ({ request: { headers: { [key]: secret } } })],
    ['JSON in an error message', (key, secret) => ({ error: { class: 'E', message: `rejected {"${key}":"${secret}"}` } })],
    ['name=value in an error message', (key, secret) => ({ error: { class: 'E', message: `rejected: ${key}=${secret}` } })],
    ['XML in a response', (key, secret) => ({ response: { status: 400, body: `<r><${key}>${secret}</${key}></r>` } })],
  ];

  it.each(shapes)('holds in a %s for 176 key variants', async (_shape, place) => {
    for (let run = 0; run < 176; run += 1) {
      const key = keyVariant(run);
      const secret = secretOf(run);
      const record = await recorded({
        integration: 'gen',
        operation: 'op',
        direction: 'outbound',
        startedAt: new Date(0),
        durationMs: 1,
        outcome: 'failure',
        ...place(key, secret),
      });
      expect(leaks(record, [secret]), `key ${key}: ${JSON.stringify(record)}`).toEqual([]);
    }
  });
});

describe('redactor details', () => {
  const redactor = () => createRedactor();

  it('normalizes keys to letters and digits', () => {
    expect(normalizeKey('X-Api-Key')).toBe('xapikey');
    expect(normalizeKey('payment_method_data[card][cvc]')).toBe('paymentmethoddatacardcvc');
  });

  it('writes typed markers that keep shape and never the value', () => {
    expect(redactionMarker('card', '4111 1111 1111 1111')).toBe('[redacted:card:len=16:last4=1111]');
    expect(redactionMarker('secret', 'abcdef')).toBe('[redacted:secret:len=6]');
    expect(redactionMarker('pii', { a: 1 })).toBe('[redacted:pii:object]');
    expect(redactionMarker('pii', [1])).toBe('[redacted:pii:array]');
  });

  it('removes credentials in URL userinfo and query, keeping the rest', () => {
    expect(redactor().url('https://user:pa55@host.test/p?access_token=abc123&page=2#frag')).toBe(
      'https://[redacted:secret:len=9]@host.test/p?access_token=[redacted:secret:len=6]&page=2#frag',
    );
  });

  it('scans strings for secret shapes, keeping the auth scheme', () => {
    expect(redactor().text('call failed with Bearer abcdef123456')).toBe('call failed with Bearer [redacted:secret:len=12]');
    expect(redactor().text('jwt eyJhbGciOi.eyJzdWIiOiIx.c2lnbmF0dXJl')).toBe('jwt [redacted:secret:len=36]');
    expect(redactor().text('card 4111-1111-1111-1111 declined')).toBe('card [redacted:card:len=16:last4=1111] declined');
    expect(redactor().text('order 1234567890123 ok')).toBe('order 1234567890123 ok'); // fails Luhn: not a card
    expect(redactor().text('cnpj 12.345.678/0001-95')).toBe('cnpj [redacted:pii:len=18]');
  });

  it('keeps ordinary identifiers: UUIDs and upper-case references', () => {
    const text = 'id 3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b ref ORDE_1A2B3C4D5E6F7A8B9C0D';
    expect(redactor().text(text)).toBe(text);
  });

  it('redacts a card number sent as a JSON number, and survives cycles and depth', () => {
    const cyclic: Record<string, unknown> = { amount: 4111111111111111 };
    // eslint-disable-next-line test-flakiness/no-global-state-mutation -- the point: a self-reference the walk must survive
    cyclic.self = cyclic;
    expect(redactor().value(cyclic)).toEqual({ amount: '[redacted:card:len=16:last4=1111]', self: '[circular]' });
    const deep = Array.from({ length: 40 }).reduce<Record<string, unknown>>((inner) => ({ next: inner }), { leaf: true });
    expect(JSON.stringify(redactor().value(deep))).toContain('[truncated:depth]');
  });

  it('leaves null and boolean values under credential keys alone (they are not secrets)', () => {
    expect(redactor().value({ password: null, email_verified: true })).toEqual({ password: null, email_verified: true });
  });

  it('describes binary bodies by size only', () => {
    expect(redactor().value(new Uint8Array(12))).toBe('[binary:len=12]');
  });

  it('cannot be turned off: an empty rule set still redacts the base keys', () => {
    expect(createRedactor({ keys: [], values: [] }).value({ token: 'abcdef' })).toEqual({ token: '[redacted:secret:len=6]' });
  });

  it('applies caller value patterns everywhere', () => {
    const custom = createRedactor({ values: [/acct-\d{4}/] });
    expect(custom.text('acct-1234 and acct-9876')).toBe('[redacted:secret:len=9] and [redacted:secret:len=9]');
  });
});
