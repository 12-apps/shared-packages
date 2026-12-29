/**
 * The review's inputs (IL1 round 1, B1–B5, B7, N6, N14): each one leaked or
 * stalled on d28f30d. They are kept verbatim so the class cannot return.
 */
import { describe, expect, it } from 'vitest';

import type { IntegrationLogSink } from '../ports';
import { createIntegrationRecorder } from '../recorder';
import { createRedactor } from '../redact';
import type { AttemptInput, AttemptRequest, AttemptResponse, IntegrationAttempt } from '../types';
import { expectLinearTime, LINEAR_TIME_TIMEOUT_MS } from './linear-time';
import { REDACTION_FIXTURES } from './redact-fixtures';

const T0 = new Date(1_796_292_000_000);

/** Fake credentials assembled at run time, so no credential-shaped literal sits in the source. */
const fake = (...parts: string[]) => parts.join('_');

function input(overrides: Partial<AttemptInput>): AttemptInput {
  return {
    integration: 'acme-pay',
    operation: 'charge.create',
    direction: 'outbound',
    startedAt: T0,
    durationMs: 3,
    outcome: 'failure',
    ...overrides,
  };
}

async function recorded(attempt: AttemptInput): Promise<IntegrationAttempt> {
  const received: IntegrationAttempt[] = [];
  const sink: IntegrationLogSink = { name: 'capture', write: (record) => void received.push(record) };
  const recorder = createIntegrationRecorder({ sinks: [sink], generateId: () => 'att-1', clock: () => T0 });
  recorder.record(attempt);
  await recorder.flush();
  const [record] = received;
  if (!record) throw new Error(`nothing recorded: ${JSON.stringify(recorder.stats())}`);
  return record;
}

describe('B1: redaction is bounded and never blocks the caller', () => {
  const base64Like = 'QUJD'.repeat(262_144); // 1 MiB, one unbroken run

  it('record() with a 1 MiB base64-like body returns in under 250 ms (the scan of it alone takes seconds)', () => {
    const noop = createIntegrationRecorder({ sinks: [{ name: 'noop', write: () => undefined }] });
    // eslint-disable-next-line test-flakiness/no-random-data -- the elapsed time IS the requirement (B1); the bound sits far below the seconds an uncut scan would take, and far above a busy runner's noise (FUT-6161: 52.8 ms against 50)
    const started = performance.now();
    noop.record(input({ response: { status: 502, body: base64Like } }));
    // eslint-disable-next-line test-flakiness/no-random-data -- see above
    expect(performance.now() - started).toBeLessThan(250);
  });

  it.each([
    ['a run of one letter', (n: number) => 'a'.repeat(250_000 * n)],
    ['a base64-like run', (n: number) => 'QUJD'.repeat(65_536 * n)],
    ['dash-separated words', (n: number) => 'ab-'.repeat(83_334 * n)],
    ['digits and spaces', (n: number) => '1 '.repeat(125_000 * n)],
    ['at signs', (n: number) => 'a@'.repeat(125_000 * n)],
    ['key-value noise', (n: number) => 'k=v&'.repeat(62_500 * n)],
  ])('the redactor scans up to 512 KB of %s in linear time', async (_name, build) => {
    expect.hasAssertions(); // red when the await below is dropped
    const scanner = createRedactor();
    await expectLinearTime(build, (text) => scanner.text(text));
  }, LINEAR_TIME_TIMEOUT_MS);

  it('a large body is truncated BEFORE it is redacted, and the stored size is the real one', async () => {
    const body = `{"note":"${'x'.repeat(200_000)}","password":"hunter2"}`;
    const record = await recorded(input({ response: { status: 500, body } }));
    expect(record.response?.body).toMatchObject({ $truncated: true, bytes: body.length });
    expect(JSON.stringify(record)).not.toContain('hunter2');
  });

  it('a secret cut in half by the truncation does not leave its head behind', async () => {
    const body = `${'x '.repeat(16_378)}4111111111111111`; // the cut lands after 12 digits
    const record = await recorded(input({ response: { status: 500, body } }));
    expect(JSON.stringify(record)).not.toMatch(/4111111111/);
  });
});

describe('B2: a card number next to more digits is still a card number', () => {
  it.each([
    ['card 4111111111111111 123 ok', ['4111111111111111', ' 123 ']],
    ['pan 4111111111111111 12 30', ['4111111111111111', '12 30']],
    ['card4111111111111111', ['4111111111111111']],
    ['4111 1111 1111 1111 737', ['1111 1111 1111', '737']],
    ['ref:4111111111111111123', ['4111111111111111']],
  ])('%s', (text, forbidden) => {
    const output = createRedactor().text(text);
    for (const part of forbidden) expect(output).not.toContain(part);
    expect(output).toContain('last4=1111');
  });

  it('keeps long numeric identifiers that are not card numbers (a 44-digit fiscal key, a ms timestamp)', () => {
    const redactor = createRedactor();
    const fiscalKey = '35231212345678000190550010000001231000001234';
    expect(redactor.text(`key ${fiscalKey}`)).toBe(`key ${fiscalKey}`);
    expect(redactor.text('at 1796292000000')).toBe('at 1796292000000');
  });
});

describe('B3: form-encoded bodies are parsed whatever their key and value shape', () => {
  it('Stripe bracket keys, card first', () => {
    const redactor = createRedactor();
    const body = 'card[number]=4242424242424242&card[cvc]=123&card[exp_month]=12&card[exp_year]=2031&amount=100';
    const output = redactor.value(body) as Record<string, string>;
    expect(JSON.stringify(output)).not.toMatch(/4242424242424242|"123"|"12"|2031/);
    expect(output.amount).toBe('100');
  });

  it('a value with spaces, plus signs and percent-encoding', () => {
    const output = createRedactor().value('password=hunter2&note=hello world&memo=a+b%20c') as Record<string, string>;
    expect(output.password).toMatch(/^\[redacted:secret/);
    expect(output.note).toBe('hello world');
    expect(output.memo).toBe('a b c');
  });

  it('the same through record()', async () => {
    const record = await recorded(input({ request: { body: 'card[number]=4242424242424242&card[cvc]=123&password=hunter2&x=1 2' } }));
    expect(JSON.stringify(record)).not.toMatch(/4242424242424242|hunter2|"123"/);
  });
});

describe('B4: one key classifier, deny by default, on every path', () => {
  const sensitive = [
    'key', 'auth', 'pass', 'pwd', 'passphrase', 'client_key', 'x-merchant-key', 'x-auth', 'x-client-key',
    'ocp-apim-subscription-key', 'card_pin', 'document', 'cpf', 'cnpj', 'tax_id', 'secretKey', 'Merchant-Key',
  ];
  const value = 'Zq8vulnerable0value';

  it.each(sensitive)('%s is removed from a header, a JSON body, a form, a query and free text', (name) => {
    const redactor = createRedactor();
    expect(JSON.stringify(redactor.headers({ [name]: value }))).not.toContain(value);
    expect(JSON.stringify(redactor.value({ outer: { [name]: value } }))).not.toContain(value);
    expect(JSON.stringify(redactor.value(`${name}=${value}&a=1`))).not.toContain(value);
    expect(redactor.url(`https://h.test/api?${name}=${value}`)).not.toContain(value);
    expect(redactor.text(`failed: ${name}=${value}`)).not.toContain(value);
    expect(redactor.text(`failed: "${name}": "${value}"`)).not.toContain(value);
    expect(redactor.text(`${name}: ${value}`)).not.toContain(value);
    expect(redactor.text(`<${name}>${value}</${name}>`)).not.toContain(value);
  });

  it('an OAuth code in a query or a form is removed', () => {
    const oauth = createRedactor();
    expect(oauth.url('https://h.test/cb?code=AbC123xyz&state=s1')).not.toContain('AbC123xyz');
    expect(JSON.stringify(oauth.value('grant_type=authorization_code&code=AbC123xyz'))).not.toContain('AbC123xyz');
  });

  const oauthFields = ['code', 'code_verifier', 'refresh_token', 'id_token', 'client_assertion'];

  it.each(oauthFields)('the OAuth %s is removed from a JSON body, a form body and a query string', (name) => {
    const token = createRedactor();
    const secret = 'Qx7oauthvalue0secret';
    const json = token.value({ grant_type: 'authorization_code', redirect_uri: 'https://h.test/cb', [name]: secret });
    expect(JSON.stringify(json)).not.toContain(secret);
    expect(JSON.stringify(json)).toContain('authorization_code');
    expect(JSON.stringify(token.value(`grant_type=authorization_code&${name}=${secret}`))).not.toContain(secret);
    expect(token.url(`https://h.test/token?${name}=${secret}&state=s1`)).not.toContain(secret);
  });

  it('JSON inside an error message, and the fiscal XML shape', () => {
    const scrubber = createRedactor();
    const message = 'Bad request: {"client_secret":"abcdef0123456789","api_key":"zzzz-1111"}';
    expect(scrubber.text(message)).not.toMatch(/abcdef0123456789|zzzz-1111/);
    const xml = '<infNFe><dest><CPF>12345678909</CPF><CNPJ>12345678000195</CNPJ></dest><password>hunter2</password></infNFe>';
    expect(scrubber.text(xml)).not.toMatch(/12345678909|12345678000195|hunter2/);
    expect(scrubber.text(xml)).toContain('<infNFe><dest><CPF>');
  });

  it('keeps the keys that only look alike: idempotency keys, authors, error codes in JSON', () => {
    const lookalike = createRedactor();
    expect(lookalike.headers({ 'x-idempotency-key': 'idem-1' })).toEqual({ 'x-idempotency-key': 'idem-1' });
    expect(lookalike.value({ author: 'ana', code: 'card_declined' })).toEqual({ author: 'ana', code: 'card_declined' });
  });
});

describe('IL4a: a customer document (CPF/CNPJ) is removed wherever a provider puts it', () => {
  it('customer.document in JSON, and the legacy <document> XML element', async () => {
    const record = await recorded(
      input({
        request: { body: { customer: { name: 'A', document: '12345678909', document_type: 'CPF' } } },
        response: { status: 400, body: '<errors><customer><document>11222333000181</document></customer></errors>' },
      }),
    );
    expect(JSON.stringify(record)).not.toMatch(/12345678909|11222333000181/);
    expect(record.request?.body).toMatchObject({ customer: { document: '[redacted:pii:len=11]', document_type: 'CPF' } });
  });
});

describe('B5: a caller RegExp is never used statefully', () => {
  it('a /g key rule matches every key, not every other one', () => {
    const output = createRedactor({ keys: [/merchant/g] }).value({ merchant_a: 'x', merchant_b: 'y', merchant_c: 'z' });
    expect(JSON.stringify(output)).not.toMatch(/"[xyz]"/);
  });

  it('a /y value rule matches anywhere', () => {
    const sticky = createRedactor({ values: [/secretword/y] });
    expect(sticky.text('a secretword b')).not.toContain('secretword');
    expect(sticky.text('c secretword d')).not.toContain('secretword');
  });
});

describe('B7: provider object ids are ids, not secrets', () => {
  const ids = [
    'pi_3MtwBwLkdIwHu7ix28a3tqPa',
    'ch_3MmlLrLkdIwHu7ix0snN0B15',
    'evt_1NG8Du2eZvKYlo2CUI79vXWy',
    're_3MtwBwLkdIwHu7ix0t8fJk6n',
    'cus_NffrFeUfNV2Hib',
    'CHAR_8A7B6C5D-4E3F-2A1B-0C9D-8E7F6A5B4C3D',
    'ORDE_1A2B3C4D-5E6F-7A8B-9C0D-1E2F3A4B5C6D',
    '3f1e9c2a-7b4d-4e8f-9a1c-2d3e4f5a6b7c',
  ];

  it.each(ids)('%s survives in a body', (id) => {
    expect(createRedactor().value({ id, payment_intent: id })).toEqual({ id, payment_intent: id });
  });

  it.each(ids)('%s is kept as a correlation value', async (id) => {
    const record = await recorded(input({ correlation: { payment: id } }));
    expect(record.correlation).toEqual({ payment: id });
  });

  it('secret keys and client secrets stay redacted', () => {
    const keys = createRedactor();
    for (const secret of [
      fake('sk', 'live', '51NzQ8rLkJ2hG4fD6sA8pO0iU'),
      fake('rk', 'test', '51NzQ8rLkJ2hG4fD6sA8pO0iU'),
      fake('whsec', '5257a869e7ecebeda32affa62cdca3fa'),
      fake('pi', '3MtwBwLkdIwHu7ix28a3tqPa', 'secret', 'YrKJUKribcBjcG8HVhfZluoGH'),
      fake('ghp', '16C7e42F292c6912E7710c838347Ae178B4a'),
    ]) {
      expect(keys.text(`value ${secret} end`)).not.toContain(secret);
    }
  });
});

describe('R1 (round 3): only listed provider object-id prefixes are exempt from the token guess', () => {
  it('a word_<token> is removed from free text and from a body, while pi_/ch_/evt_ ids survive', () => {
    const wordTokens = [
      fake('secret', 'AbCdEf1234567890AbCdEf1234567890abc'),
      fake('live', 'AbCdEf1234567890AbCdEf12'),
      fake('test', 'dHar9Kx2LmN5pQ7rS0tU3vW6'),
    ];
    const objectIds = ['pi_3MtwBwLkdIwHu7ix28a3tqPa', 'ch_3MmlLrLkdIwHu7ix0snN0B15', 'evt_1NG8Du2eZvKYlo2CUI79vXWy'];
    const guess = createRedactor();
    const text = guess.text(`data ${wordTokens.join(' ')} ${objectIds.join(' ')}`);
    const body = JSON.stringify(guess.value({ data: `${wordTokens.join(' ')} ${objectIds.join(' ')}` }));
    for (const token of wordTokens) {
      expect(text).not.toContain(token);
      expect(body).not.toContain(token);
    }
    for (const id of objectIds) {
      expect(text).toContain(id);
      expect(body).toContain(id);
    }
  });

  it.each(['key', 'token', 'api', 'apikey', 'auth'])('a %s_<token> is removed too', (prefix) => {
    const secret = fake(prefix, 'dHar9Kx2LmN5pQ7rS0tU3vW6');
    expect(createRedactor().text(`got ${secret}`)).not.toContain(secret);
  });
});

/** A body past twice the 16 KiB cap: the padding lands before or after the secrets. */
const PADDING = 'lorem ipsum dolor sit amet '.repeat(1_500); // ~40 KB

function parsedObject(body: string): unknown {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return undefined;
  }
}

/** A JSON string is padded inside its object (it stays JSON); a form body gets one more field. */
function padded(body: unknown, where: 'first' | 'last'): unknown {
  if (typeof body === 'string') {
    const json = parsedObject(body);
    if (json !== undefined) return JSON.stringify(padded(json, where));
    return where === 'first' ? `note=${PADDING}&${body}` : `${body}&note=${PADDING}`;
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return body;
  return where === 'first' ? { note: PADDING, ...body } : { ...body, note: PADDING };
}

function paddedInput(fixture: AttemptInput, where: 'first' | 'last', asJsonString: boolean): AttemptInput {
  const pad = <T extends AttemptRequest | AttemptResponse>(part: T | undefined): T | undefined => {
    if (part?.body === undefined) return part;
    const body = padded(part.body, where);
    return { ...part, body: asJsonString && typeof body === 'object' ? JSON.stringify(body) : body };
  };
  return { ...fixture, request: pad(fixture.request), response: pad(fixture.response) };
}

describe('R2 (round 3): a body past the cap is redacted by its keys before it is cut', () => {
  const cases = REDACTION_FIXTURES.flatMap((fixture) =>
    (['first', 'last'] as const).flatMap((where) =>
      [false, true].map((asJsonString) => [fixture.name, where, asJsonString ? 'a JSON string' : 'an object', fixture, asJsonString] as const),
    ),
  );

  it.each(cases)('%s, padding %s, as %s, leaks nothing', async (_name, where, _shape, fixture, asJsonString) => {
    const record = await recorded(paddedInput(fixture.input, where, asJsonString));
    const serialized = JSON.stringify(record);
    expect(fixture.secrets.filter((secret) => serialized.includes(secret))).toEqual([]);
  });

  it('the review input: a saved card id and its holder next to a 40 KB note', async () => {
    const charges = [{ payment_method: { card: { id: 'CARD_AB12CD34', holder: { name: 'ANA SOUZA' } } } }];
    const note = 'x'.repeat(40_000);
    const bodies = [{ charges, note }, { note, charges }];
    for (const shape of [...bodies, ...bodies.map((body) => JSON.stringify(body))]) {
      const record = await recorded(input({ request: { method: 'POST', body: shape } }));
      expect(JSON.stringify(record)).not.toMatch(/CARD_AB12CD34|ANA SOUZA/);
      expect(record.request?.body).toMatchObject({ $truncated: true });
    }
  });

  it('three 5 MB bodies (an object, a JSON string, plain text) are recorded in under 1 s (they are cut before the scan, which alone takes seconds)', () => {
    const huge = 'QUJD'.repeat(1_310_720);
    const fast = createIntegrationRecorder({ sinks: [{ name: 'noop', write: () => undefined }] });
    // eslint-disable-next-line test-flakiness/no-random-data -- the elapsed time IS the requirement (B1, R2)
    const started = performance.now();
    fast.record(input({ response: { status: 502, body: { note: huge, password: 'p' } } }));
    fast.record(input({ response: { status: 502, body: JSON.stringify({ note: huge }) } }));
    fast.record(input({ response: { status: 502, body: huge } }));
    // eslint-disable-next-line test-flakiness/no-random-data -- see above
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});

describe('round 3, non-blocking: quoted values in free text', () => {
  it('an escaped quote does not end the value early', () => {
    const quotes = createRedactor();
    const out = quotes.text('failed: {"password": "ab\\"cdSECRETTAIL", "user": "u1"}');
    expect(out).not.toContain('SECRETTAIL');
    expect(out).toContain('"user": "u1"');
  });

  it('a quoted or bare value past 512 characters is removed whole', () => {
    const long = createRedactor();
    const value = `${'a'.repeat(600)}TAILSECRET`;
    for (const text of [`"token": "${value}" next`, `token=${value} next`, `'token': '${value}' next`]) {
      const out = long.text(text);
      expect(out).not.toMatch(/TAILSECRET|aaaa/);
      expect(out).toContain('next');
    }
  });
});

describe('N6: every body serializes', () => {
  it('a BigInt becomes a string and a shared (non-circular) reference is kept', async () => {
    const shared = { brand: 'visa' };
    const at = new Date(1_796_292_000_000);
    const record = await recorded(input({ request: { body: { amount: 10n, a: shared, b: shared, at } } }));
    expect(record.request?.body).toEqual({ amount: '10', a: { brand: 'visa' }, b: { brand: 'visa' }, at: '2026-12-03T10:00:00.000Z' });
    expect(() => JSON.stringify(record)).not.toThrow();
  });

  it('a body with a BigInt past the cap is still capped', async () => {
    const record = await recorded(input({ request: { body: { n: 1n, filler: 'x'.repeat(40_000) } } }));
    expect(record.request?.body).toMatchObject({ $truncated: true });
  });
});

describe('N14: unformatted tax ids in free text', () => {
  it('a CPF and a CNPJ whose check digits hold are removed; other 11- and 14-digit numbers are kept', () => {
    const taxIds = createRedactor();
    expect(taxIds.text('customer 12345678909 merchant 11222333000181')).not.toMatch(/12345678909|11222333000181/);
    expect(taxIds.text('ref 12345678901 batch 11222333000100')).toBe('ref 12345678901 batch 11222333000100');
  });
});
