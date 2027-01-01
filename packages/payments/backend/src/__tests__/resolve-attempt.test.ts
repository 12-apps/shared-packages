import { describe, expect, it } from 'vitest';

import { AmbiguousChargeError, ChargeNotPersistedError, CredentialsError } from '../core/errors';
import { currentExchangeContext, enableExchangeContext } from '../core/exchange-log';
import { createPaymentsGateway } from '../core/gateway';
import type { AttemptLedger, ChargeAttemptRecord, ChargeStore } from '../core/ports';
import type { PaymentProviderAdapter } from '../core/provider';
import { defineProviders } from '../core/registry';
import type { ChargeInput, ChargeSnapshot, ChargeStatus, MerchantRef, PaymentMethodKind } from '../core/types';
import { createMemoryAttemptLedger, createMemoryChargeStore, createMemoryCredentialStore } from '../memory';
import { createMemoryWebhookInbox } from '../memory-webhook-inbox';
import { OTHER_TENANT, pixInput, STUB_CREDS, TENANT } from './fixtures';

/**
 * Asking about an earlier attempt without charging (FUT-9770).
 *
 * The one rule behind every case: `createCharge` is never called by the ask.
 * `world().charged()` lists every `createCharge` the fake providers received,
 * and each test ends on it.
 */

const KEY = 'invoice-7';
const REFERENCE = 'ref-7';
const ASK = { idempotencyKey: KEY, reference: REFERENCE };
const INPUT: ChargeInput = { ...pixInput(REFERENCE), idempotencyKey: KEY };

interface Script {
  /** The lookup by reference. `'NONE'`: the adapter has no such lookup. */
  find?: 'NONE' | ((reference: string) => Promise<ChargeSnapshot | null>);
  read?: (id: string) => Promise<ChargeSnapshot>;
  charge?: (input: ChargeInput) => Promise<ChargeSnapshot>;
  methods?: PaymentMethodKind[];
  manual?: boolean;
}

function snapshot(provider: string, status: ChargeStatus, id = `${provider}_1`): ChargeSnapshot {
  return { provider, providerChargeId: id, status, amount: { amountCents: 4990, currency: 'BRL' }, method: 'PIX' };
}

/** The request was on the wire and its answer was lost: nobody knows. */
function lostAnswer(): Error {
  return Object.assign(new TypeError('fetch failed'), {
    cause: Object.assign(new Error('headers timeout'), { code: 'UND_ERR_HEADERS_TIMEOUT' }),
  });
}

function deferred<T>() {
  const waiting: Array<(value: T) => void> = [];
  const promise = new Promise<T>((done) => { waiting.push(done); });
  return { promise, resolve: (value: T) => waiting.forEach((done) => done(value)) };
}

/** Answers each call with the next step; an `Error` is thrown. */
function inTurn<T>(...steps: Array<T | Error>): () => Promise<T> {
  const left = [...steps];
  return async () => {
    const step = left.shift();
    if (step instanceof Error) throw step;
    if (step === undefined) throw new Error('called more often than the test scripted');
    return step;
  };
}

function fakeProvider(name: string, script: Script, calls: { charged: string[]; asked: string[] }): PaymentProviderAdapter {
  return {
    name,
    displayName: name,
    capabilities: {
      methods: script.methods ?? ['PIX'],
      savedCards: false,
      refunds: false,
      partialRefunds: false,
      splits: false,
      webhooks: true,
      tokenization: 'NONE',
      ...(script.manual ? { confirmation: 'MANUAL' as const } : {}),
    },
    credentialSchema: [],
    verifyCredentials: async () => ({ ok: true }),
    async createCharge(input) {
      calls.charged.push(name);
      return script.charge ? script.charge(input) : snapshot(name, 'PENDING');
    },
    async getCharge(id) {
      calls.asked.push(`${name} read ${id}`);
      return script.read ? script.read(id) : snapshot(name, 'PENDING', id);
    },
    webhook: { verify: async () => true, parse: async () => [] },
    clientConfig: () => ({ provider: name, tokenization: 'NONE' }),
    ...(script.find === 'NONE' ? {} : {
      async findChargeByReference(reference: string) {
        calls.asked.push(`${name} find ${reference}`);
        return script.find && script.find !== 'NONE' ? script.find(reference) : null;
      },
    }),
  };
}

function world(
  scripts: Record<string, Script> = { a: {} },
  over: { attempts?: Partial<AttemptLedger>; charges?: Partial<ChargeStore> } = {},
) {
  const calls = { charged: [] as string[], asked: [] as string[] };
  const credentials = createMemoryCredentialStore();
  const charges = createMemoryChargeStore();
  const ledger = createMemoryAttemptLedger();
  const providers: Record<string, PaymentProviderAdapter> = {};
  for (const [name, script] of Object.entries(scripts)) {
    providers[name] = fakeProvider(name, script, calls);
    credentials.set(TENANT, name, STUB_CREDS);
  }
  const start = () => createPaymentsGateway({
    providers: defineProviders(providers),
    credentials,
    charges: { ...charges, ...over.charges },
    webhooks: createMemoryWebhookInbox(),
    attempts: { ...ledger, ...over.attempts },
  });
  return {
    gateway: start(),
    /** Another process: the same stores and providers, and a lock of its own. */
    otherProcess: start,
    credentials, charges, ledger,
    asked: () => calls.asked,
    charged: () => calls.charged,
    /** An attempt an earlier charge left under the key. */
    async left(outcome: ChargeAttemptRecord['outcome'], more: Partial<ChargeAttemptRecord> = {}) {
      const attemptNo = ledger.all().length + 1;
      await ledger.record({ merchant: TENANT, idempotencyKey: KEY, reference: REFERENCE, provider: 'a', attemptNo, outcome, ...more });
    },
  };
}

const NOT_CHARGED = { failureBucket: 'AMBIGUOUS', probeResult: 'NOT_CHARGED' } as const;
const LAST_STOPPED = { failureBucket: 'AMBIGUOUS', probeResult: 'PROBE_FAILED' } as const;

describe('resolveAttempt: the provider has the charge', () => {
  it.each(['PAID', 'PENDING', 'DECLINED'] as const)('T1/T2: a STOPPED attempt whose charge is %s is stored, returned and recorded as adopted', async (status) => {
    const given = world({ a: { find: async () => snapshot('a', status) } });
    await given.left('STOPPED', LAST_STOPPED);

    const answer = await given.gateway.resolveAttempt(TENANT, ASK);

    const stored = await given.charges.findByIdempotencyKey(TENANT, KEY);
    expect(stored).toMatchObject({ providerChargeId: 'a_1', reference: REFERENCE, idempotencyKey: KEY, snapshot: { status } });
    expect(answer).toEqual({ answer: 'CHARGE', charge: stored });
    expect(given.ledger.all()).toHaveLength(2);
    expect(given.ledger.all()[1]).toMatchObject({
      outcome: 'ADOPTED', failureBucket: 'AMBIGUOUS', probeResult: 'CHARGE_FOUND',
      providerChargeId: 'a_1', reference: REFERENCE, attemptNo: 2,
    });
    expect(given.asked()).toEqual([`a find ${REFERENCE}`]);
    expect(given.charged()).toEqual([]);
  });

  it('T1 after a real charge whose answer and check were both lost', async () => {
    const w = world({ a: {
      charge: async () => { throw lostAnswer(); },
      find: inTurn(lostAnswer(), snapshot('a', 'PAID')),
    } });
    await expect(w.gateway.charge(TENANT, INPUT)).rejects.toBeInstanceOf(AmbiguousChargeError);

    const answer = await w.gateway.resolveAttempt(TENANT, ASK);
    expect(answer).toMatchObject({ answer: 'CHARGE', charge: { snapshot: { status: 'PAID' } } });

    // A later charge with the key takes the adopted one and asks nobody.
    const asked = w.asked().length;
    const later = await w.gateway.charge(TENANT, INPUT);
    expect(later).toEqual(answer.answer === 'CHARGE' ? answer.charge : null);
    expect(w.asked()).toHaveLength(asked);
    expect(w.charged()).toEqual(['a']);
  });

  it.each(['SUCCEEDED', 'ADOPTED'] as const)('T4: %s with a charge id and nothing stored is fetched and stored', async (outcome) => {
    const given = world({ a: { read: async (id) => ({ ...snapshot('a', 'PAID', id), returnedAtLeast: { cents: 100 } }) } });
    await given.left(outcome, { providerChargeId: 'a_9' });

    const answer = await given.gateway.resolveAttempt(TENANT, ASK);

    const stored = await given.charges.findByIdempotencyKey(TENANT, KEY);
    expect(stored).toMatchObject({ providerChargeId: 'a_9', reference: REFERENCE, snapshot: { status: 'PAID' } });
    expect(stored?.snapshot).not.toHaveProperty('returnedAtLeast');
    expect(answer).toEqual({ answer: 'CHARGE', charge: stored });
    expect(given.ledger.all()).toHaveLength(1);
    expect(given.asked()).toEqual(['a read a_9']);
    expect(given.charged()).toEqual([]);
  });

  it('T4: of two charges recorded and not stored, the last one is read, as a retried charge reads it', async () => {
    const w = world({ a: {}, b: {} });
    await w.left('ADOPTED', { providerChargeId: 'a_1' });
    await w.left('SUCCEEDED', { provider: 'b', providerChargeId: 'b_1' });
    expect(await w.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'b_1' } });
    expect(w.asked()).toEqual(['b read b_1']);
    expect(w.charged()).toEqual([]);
  });

  it('the integration log files the lookup under the new attempt and the read under the recorded one', async () => {
    enableExchangeContext();
    const numbers: Array<number | undefined> = [];
    const w = world({ a: {
      find: async () => { numbers.push(currentExchangeContext()?.attempt); return null; },
      read: async (id) => { numbers.push(currentExchangeContext()?.attempt); return snapshot('a', 'PAID', id); },
    } });
    await w.left('STOPPED', LAST_STOPPED);
    await w.gateway.resolveAttempt(TENANT, ASK);
    await w.left('SUCCEEDED', { providerChargeId: 'a_1' });
    await w.gateway.resolveAttempt(TENANT, ASK);
    expect(numbers).toEqual([2, 3]);
    expect(w.charged()).toEqual([]);
  });

  it('a charge already stored under the key is returned as it is, and nobody is asked', async () => {
    const w = world();
    const stored = await w.charges.create({ merchant: TENANT, reference: REFERENCE, snapshot: snapshot('a', 'EXPIRED'), idempotencyKey: KEY });
    await w.left('SUCCEEDED', { providerChargeId: 'a_1' });
    expect(await w.gateway.resolveAttempt(TENANT, ASK)).toEqual({ answer: 'CHARGE', charge: stored });
    expect(w.asked()).toEqual([]);
    expect(w.charged()).toEqual([]);
  });

  it('T10: a provider that no longer offers the payment method is still asked', async () => {
    const w = world({ a: { methods: [], find: async () => snapshot('a', 'PAID') } });
    await w.left('STOPPED', LAST_STOPPED);
    expect(await w.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CHARGE' });
    expect(w.charged()).toEqual([]);
  });
});

describe('resolveAttempt: no charge', () => {
  it('T9: nothing under the key is "no attempt", and the provider is not called', async () => {
    const w = world();
    await w.ledger.record({ merchant: OTHER_TENANT, idempotencyKey: KEY, reference: REFERENCE, provider: 'a', attemptNo: 1, outcome: 'STOPPED' });
    expect(await w.gateway.resolveAttempt(TENANT, ASK)).toEqual({ answer: 'NO_ATTEMPT' });
    expect(w.asked()).toEqual([]);
    expect(w.charged()).toEqual([]);
  });

  it('T3/T12: the provider has none, and the same ask sent again reads that answer', async () => {
    const w = world();
    await w.left('STOPPED', LAST_STOPPED);

    expect(await w.gateway.resolveAttempt(TENANT, ASK)).toEqual({ answer: 'NO_CHARGE' });
    expect(w.ledger.all()[1]).toMatchObject({
      outcome: 'FAILED_OVER', failureBucket: 'AMBIGUOUS', probeResult: 'NOT_CHARGED', attemptNo: 2, reference: REFERENCE,
    });
    expect(await w.gateway.resolveAttempt(TENANT, ASK)).toEqual({ answer: 'NO_CHARGE' });
    expect(w.ledger.all()).toHaveLength(2);
    expect(w.asked()).toEqual([`a find ${REFERENCE}`]);
    expect(w.charged()).toEqual([]);
  });

  it('a later charge after a proven "no charge" checks once more, then charges the next provider', async () => {
    const w = world({ a: {}, b: {} });
    await w.left('STOPPED', LAST_STOPPED);
    await w.gateway.resolveAttempt(TENANT, ASK);
    expect(w.charged()).toEqual([]);
    const charge = await w.gateway.charge(TENANT, INPUT);
    expect(charge.provider).toBe('b');
    expect(w.asked()).toEqual([`a find ${REFERENCE}`, `a find ${REFERENCE}`]);
    expect(w.charged()).toEqual(['b']);
  });

  it.each([
    ['skipped', [['SKIPPED', {}]]],
    ['declined', [['DECLINED', { providerChargeId: 'a_3' }]]],
    ['failed before it was sent', [['FAILED_OVER', { failureBucket: 'DEFINITELY_NOT_CHARGED' }]]],
    ['checked and not charged', [['FAILED_OVER', { failureBucket: 'AMBIGUOUS', probeResult: 'NOT_CHARGED' }]]],
    ['stopped, then proven', [['STOPPED', LAST_STOPPED], ['DECLINED', {}], ['FAILED_OVER', { probeResult: 'NOT_CHARGED' }], ['DECLINED', {}]]],
    ['two providers stopped, each proven later', [
      ['STOPPED', LAST_STOPPED], ['STOPPED', { ...LAST_STOPPED, provider: 'b' }],
      ['FAILED_OVER', { probeResult: 'NOT_CHARGED', provider: 'b' }], ['FAILED_OVER', { probeResult: 'NOT_CHARGED' }],
    ]],
  ] as [string, [ChargeAttemptRecord['outcome'], Partial<ChargeAttemptRecord>][]][])('N2: attempts that prove it (%s) answer without a call', async (_name, rows) => {
    const given = world();
    for (const [outcome, more] of rows) await given.left(outcome, more);
    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toEqual({ answer: 'NO_CHARGE' });
    expect(given.ledger.all()).toHaveLength(rows.length);
    expect(given.asked()).toEqual([]);
    expect(given.charged()).toEqual([]);
  });
});

/** Refused before anything was sent: proof about that attempt alone. */
function neverSent(): Error {
  return Object.assign(new TypeError('fetch failed'), {
    cause: Object.assign(new Error('connect refused'), { code: 'ECONNREFUSED' }),
  });
}

describe('resolveAttempt: which row answers a stopped attempt', () => {
  it('two processes charge at once, one loses its answer and the other is refused: the provider is still asked', async () => {
    const refusal = deferred<null>();
    const steps = [
      async () => { throw lostAnswer(); },
      async () => { await refusal.promise; throw neverSent(); },
    ];
    const given = world({ a: {
      charge: async () => steps.shift()?.() ?? snapshot('a', 'PENDING', 'a_second'),
      find: inTurn(lostAnswer(), snapshot('a', 'PAID')),
    } });
    const lost = given.gateway.charge(TENANT, INPUT);
    const refused = given.otherProcess().charge(TENANT, INPUT);
    await expect(lost).rejects.toBeInstanceOf(AmbiguousChargeError);
    refusal.resolve(null);
    await expect(refused).rejects.toThrow();
    const byOutcome = (row: ChargeAttemptRecord) => `${row.outcome} ${row.failureBucket}`;
    expect(given.ledger.all().map(byOutcome)).toEqual(['STOPPED AMBIGUOUS', 'FAILED_OVER DEFINITELY_NOT_CHARGED']);

    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({
      answer: 'CHARGE', charge: { providerChargeId: 'a_1', snapshot: { status: 'PAID' } },
    });
    expect(given.charged()).toEqual(['a', 'a']);
  });

  it.each([
    ['never sent', 'FAILED_OVER', { failureBucket: 'DEFINITELY_NOT_CHARGED' }],
    ['declined', 'DECLINED', {}],
    ['skipped', 'SKIPPED', { failureBucket: 'DEFINITELY_NOT_CHARGED' }],
    ['checked at another provider', 'FAILED_OVER', { ...NOT_CHARGED, provider: 'b' }],
    ['checked under another reference', 'FAILED_OVER', { ...NOT_CHARGED, reference: 'ref-7--2' }],
  ] as [string, ChargeAttemptRecord['outcome'], Partial<ChargeAttemptRecord>][])('a later attempt that was %s does not answer it', async (_name, outcome, more) => {
    const given = world({ a: { find: async () => snapshot('a', 'PAID') }, b: {} });
    await given.left('STOPPED', LAST_STOPPED);
    await given.left(outcome, more);
    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'a_1' } });
    expect(given.asked()).toEqual([`a find ${REFERENCE}`]);
    expect(given.charged()).toEqual([]);
  });

  it('a proof from before the stop does not answer it', async () => {
    const given = world({ a: { find: async () => snapshot('a', 'PAID') } });
    await given.left('FAILED_OVER', NOT_CHARGED);
    await given.left('STOPPED', LAST_STOPPED);
    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CHARGE' });
    expect(given.charged()).toEqual([]);
  });

  it('a stopped and proven, then b stopped: only b is asked', async () => {
    const given = world({ a: {}, b: { find: async () => snapshot('b', 'PAID') } });
    await given.left('STOPPED', LAST_STOPPED);
    await given.left('FAILED_OVER', NOT_CHARGED);
    await given.left('STOPPED', { ...LAST_STOPPED, provider: 'b' });
    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'b_1' } });
    expect(given.asked()).toEqual([`b find ${REFERENCE}`]);
    expect(given.charged()).toEqual([]);
  });

  it('a and b stopped, then b proven: only a is asked', async () => {
    const given = world({ a: { find: async () => snapshot('a', 'PAID') }, b: {} });
    await given.left('STOPPED', LAST_STOPPED);
    await given.left('STOPPED', { ...LAST_STOPPED, provider: 'b' });
    await given.left('FAILED_OVER', { ...NOT_CHARGED, provider: 'b' });
    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'a_1' } });
    expect(given.asked()).toEqual([`a find ${REFERENCE}`]);
    expect(given.charged()).toEqual([]);
  });
});

describe('resolveAttempt: two providers stopped and neither proven', () => {
  type Found = ChargeStatus | null | Error;
  async function twoStopped(a: Found, b: Found) {
    const reply = (name: string, found: Found) => async () => {
      if (found instanceof Error) throw found;
      return found && snapshot(name, found);
    };
    const given = world({ a: { find: reply('a', a) }, b: { find: reply('b', b) } });
    await given.left('STOPPED', LAST_STOPPED);
    await given.left('STOPPED', { ...LAST_STOPPED, provider: 'b' });
    return given;
  }

  it.each([
    ['a', 'PAID', null],
    ['b', null, 'PAID'],
    ['a', 'PENDING', lostAnswer()],
    ['b', lostAnswer(), 'AUTHORIZED'],
    ['a', 'PAID', 'DECLINED'],
    ['b', 'REFUNDED', 'PARTIALLY_REFUNDED'],
  ] as [string, Found, Found][])('the one charge that can hold money is %s\'s', async (holder, a, b) => {
    const given = await twoStopped(a, b);
    const answer = await given.gateway.resolveAttempt(TENANT, ASK);
    expect(answer).toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: `${holder}_1` } });
    expect(given.ledger.all().filter((row) => row.outcome === 'ADOPTED')).toEqual([
      expect.objectContaining({ provider: holder, attemptNo: holder === 'a' ? 3 : 4 }),
    ]);
    expect(given.asked()).toEqual([`a find ${REFERENCE}`, `b find ${REFERENCE}`]);
    expect(given.charged()).toEqual([]);
  });

  it('both have none: no charge, and the next ask asks nobody', async () => {
    const given = await twoStopped(null, null);
    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toEqual({ answer: 'NO_CHARGE' });
    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toEqual({ answer: 'NO_CHARGE' });
    expect(given.ledger.all().slice(2)).toEqual([
      expect.objectContaining({ provider: 'a', attemptNo: 3, probeResult: 'NOT_CHARGED' }),
      expect.objectContaining({ provider: 'b', attemptNo: 4, probeResult: 'NOT_CHARGED' }),
    ]);
    expect(given.asked()).toHaveLength(2);
    expect(given.charged()).toEqual([]);
  });

  it('one has none and the other cannot say: the next ask asks only the other', async () => {
    const given = await twoStopped(null, lostAnswer());
    for (let ask = 0; ask < 2; ask += 1) {
      expect(await given.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CANNOT_SAY', reason: 'LOOKUP_FAILED', provider: 'b' });
    }
    expect(given.asked()).toEqual([`a find ${REFERENCE}`, `b find ${REFERENCE}`, `b find ${REFERENCE}`]);
    expect(given.charged()).toEqual([]);
  });

  it.each(['DECLINED', 'REFUNDED'] as const)('a %s charge does not speak for the provider that cannot say', async (status) => {
    const given = await twoStopped(status, lostAnswer());
    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CANNOT_SAY', reason: 'LOOKUP_FAILED', provider: 'b' });
    expect(await given.charges.findByIdempotencyKey(TENANT, KEY)).toBeNull();
    expect(given.ledger.all()).toHaveLength(2);
    expect(given.charged()).toEqual([]);
  });

  it('two charges that hold no money: the last one is the charge', async () => {
    const given = await twoStopped('DECLINED', 'DECLINED');
    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'b_1' } });
    expect(given.charged()).toEqual([]);
  });

  it.each([['PAID', 'PAID'], ['PENDING', 'PAID'], ['AUTHORIZED', 'PARTIALLY_REFUNDED']] as const)('both hold a charge (%s and %s): a person must look, and neither is stored', async (a, b) => {
    const given = await twoStopped(a, b);
    const answer = await given.gateway.resolveAttempt(TENANT, ASK);
    expect(answer).toMatchObject({ answer: 'CANNOT_SAY', reason: 'MORE_THAN_ONE_CHARGE', provider: 'a' });
    expect(answer).toHaveProperty('message', expect.stringMatching(/a_1 on a.*b_1 on b/));
    expect(await given.charges.findByIdempotencyKey(TENANT, KEY)).toBeNull();
    expect(given.ledger.all()).toHaveLength(2);
    expect(given.charged()).toEqual([]);
  });

  it('a provider that stopped twice is asked once', async () => {
    const given = world();
    await given.left('STOPPED', LAST_STOPPED);
    await given.left('STOPPED', LAST_STOPPED);
    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toEqual({ answer: 'NO_CHARGE' });
    expect(given.asked()).toEqual([`a find ${REFERENCE}`]);
    expect(given.ledger.all()).toHaveLength(3);
    expect(given.charged()).toEqual([]);
  });

  it('a stop under another reference is not hidden by the one asked about', async () => {
    const given = world();
    await given.left('STOPPED', LAST_STOPPED);
    await given.left('STOPPED', { ...LAST_STOPPED, reference: 'ref-7--2' });
    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CANNOT_SAY', reason: 'REFERENCE_MISMATCH', provider: 'a' });
    expect(given.asked()).toEqual([`a find ${REFERENCE}`]);
    expect(given.charged()).toEqual([]);
  });

  it('an unproven attempt beside a stop: the charge is found, and its absence proves nothing', async () => {
    for (const [found, answer] of [['PAID', { answer: 'CHARGE' }], [null, { answer: 'CANNOT_SAY', reason: 'ATTEMPT_UNPROVEN' }]] as const) {
      const given = world({ a: { find: async () => found && snapshot('a', found) } });
      await given.left('FAILED_OVER');
      await given.left('STOPPED', LAST_STOPPED);
      expect(await given.gateway.resolveAttempt(TENANT, ASK)).toMatchObject(answer);
      expect(given.charged()).toEqual([]);
    }
  });
});

describe('resolveAttempt: cannot say', () => {
  it.each(['SUCCEEDED', 'ADOPTED'] as const)('T5: %s with no charge id', async (outcome) => {
    const given = world();
    await given.left(outcome);
    await given.left('DECLINED');
    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CANNOT_SAY', reason: 'NO_CHARGE_ID', provider: 'a' });
    expect(given.asked()).toEqual([]);
    expect(given.charged()).toEqual([]);
  });

  it('T6: the provider has no lookup by reference', async () => {
    const w = world({ a: { find: 'NONE' } });
    await w.left('STOPPED', LAST_STOPPED);
    expect(await w.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CANNOT_SAY', reason: 'LOOKUP_UNSUPPORTED', provider: 'a' });
    expect(w.ledger.all()).toHaveLength(1);
    expect(w.charged()).toEqual([]);
  });

  it.each([
    ['the lookup by reference', 'STOPPED', {}],
    ['the read by id', 'SUCCEEDED', { providerChargeId: 'a_1' }],
  ] as const)('T6: %s fails, and the next ask asks again', async (_name, outcome, more) => {
    const error = lostAnswer();
    const fail = async () => { throw error; };
    const given = world({ a: { find: fail, read: fail } });
    await given.left(outcome, more);
    const answer = await given.gateway.resolveAttempt(TENANT, ASK);
    expect(answer).toMatchObject({ answer: 'CANNOT_SAY', reason: 'LOOKUP_FAILED', provider: 'a', error });
    expect(answer).toHaveProperty('message', expect.stringContaining('UND_ERR_HEADERS_TIMEOUT'));
    await given.gateway.resolveAttempt(TENANT, ASK);
    expect(given.asked()).toHaveLength(2);
    expect(given.ledger.all()).toHaveLength(1);
    expect(given.charged()).toEqual([]);
  });

  it.each([
    ['STOPPED', {}],
    ['SUCCEEDED', { providerChargeId: 'a_1' }],
  ] as const)('T6: the provider of a %s attempt is off, disconnected or unregistered', async (outcome, more) => {
    const off = world();
    off.credentials.getCredentials = async () => { throw new CredentialsError('a', 'Provider a is disabled'); };
    await off.left(outcome, more);
    expect(await off.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({
      answer: 'CANNOT_SAY', reason: 'PROVIDER_NOT_CONNECTED', provider: 'a', message: expect.stringContaining('disabled'),
    });

    const gone = world();
    gone.credentials.getCredentials = async () => null;
    await gone.left(outcome, more);
    expect(await gone.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CANNOT_SAY', reason: 'PROVIDER_NOT_CONNECTED' });

    const unknown = world();
    await unknown.left(outcome, { ...more, provider: 'retired' });
    expect(await unknown.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({
      answer: 'CANNOT_SAY', reason: 'PROVIDER_UNREGISTERED', provider: 'retired',
    });
    for (const given of [off, gone, unknown]) {
      expect(given.asked()).toEqual([]);
      expect(given.charged()).toEqual([]);
    }
  });

  it.each([
    ['STOPPED', {}],
    ['SUCCEEDED', { providerChargeId: 'a_1' }],
  ] as const)('T7: a provider confirmed by hand, %s', async (outcome, more) => {
    const given = world({ a: { manual: true } });
    await given.left(outcome, more);
    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CANNOT_SAY', reason: 'CONFIRMED_BY_HAND', provider: 'a' });
    expect(given.asked()).toEqual([]);
    expect(given.charged()).toEqual([]);
  });

  it.each(['PENDING', 'PAID', 'EXPIRED'] as const)('T8: an attempt naming another key\'s %s charge', async (status) => {
    for (const outcome of ['SUCCEEDED', 'DECLINED'] as const) {
      const given = world();
      await given.charges.create({ merchant: TENANT, reference: REFERENCE, snapshot: snapshot('a', status), idempotencyKey: 'another-key' });
      await given.left(outcome, { providerChargeId: 'a_1' });
      const answer = await given.gateway.resolveAttempt(TENANT, ASK);
      expect(answer).toMatchObject({ answer: 'CANNOT_SAY', reason: 'ANOTHER_KEYS_CHARGE', provider: 'a' });
      expect(answer).not.toHaveProperty('charge');
      expect(given.asked()).toEqual([]);
      expect(given.charged()).toEqual([]);
    }
  });

  it.each([
    ['another key', TENANT, 'another-key'],
    ['the same key at another merchant', OTHER_TENANT, KEY],
    ['the same key and id, as the platform', { kind: 'PLATFORM', id: TENANT.id }, KEY],
  ] as [string, MerchantRef, string][])('T8: the lookup finds the charge of %s, which is neither adopted nor returned', async (_name, merchant, idempotencyKey) => {
    const given = world({ a: { find: async () => snapshot('a', 'PAID') } });
    await given.charges.create({ merchant, reference: REFERENCE, snapshot: snapshot('a', 'PAID'), idempotencyKey });
    await given.left('STOPPED', LAST_STOPPED);
    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CANNOT_SAY', reason: 'ANOTHER_KEYS_CHARGE' });
    expect(given.ledger.all()).toHaveLength(1);
    expect(given.charged()).toEqual([]);
  });

  it('T8: the save meets a charge another key stored in the meantime', async () => {
    const shelf = createMemoryChargeStore();
    const w = world({ a: { find: async () => snapshot('a', 'PAID') } }, { charges: {
      create: async (row) => shelf.create({ ...row, idempotencyKey: 'another-key' }),
    } });
    await w.left('STOPPED', LAST_STOPPED);
    expect(await w.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CANNOT_SAY', reason: 'ANOTHER_KEYS_CHARGE' });
    expect(w.charged()).toEqual([]);
  });

  it.each([
    ['with no stop', [['FAILED_OVER', { failureBucket: 'AMBIGUOUS', probeResult: 'PROBE_FAILED' }]]],
    ['before a stop that was proven', [['FAILED_OVER', {}], ['STOPPED', LAST_STOPPED], ['FAILED_OVER', NOT_CHARGED]]],
    ['after one', [['STOPPED', LAST_STOPPED], ['FAILED_OVER', NOT_CHARGED], ['FAILED_OVER', {}]]],
  ] as [string, [ChargeAttemptRecord['outcome'], Partial<ChargeAttemptRecord>][]][])('U8: an attempt that proves nothing, %s', async (_name, rows) => {
    const given = world();
    for (const [outcome, more] of rows) await given.left(outcome, more);
    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CANNOT_SAY', reason: 'ATTEMPT_UNPROVEN', provider: 'a' });
    expect(given.asked()).toEqual([]);
    expect(given.charged()).toEqual([]);
  });

  it.each([
    ['STOPPED', {}],
    ['SUCCEEDED', { providerChargeId: 'a_1' }],
  ] as const)('U9: a %s attempt made with another reference is not asked about by the wrong one', async (outcome, more) => {
    const given = world();
    await given.left(outcome, { ...more, reference: 'ref-7--2' });
    expect(await given.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CANNOT_SAY', reason: 'REFERENCE_MISMATCH', provider: 'a' });
    expect(given.asked()).toEqual([]);
    expect(given.ledger.all()).toHaveLength(1);
    expect(given.charged()).toEqual([]);
  });

  it('U10: the charge exists and saving it fails; the next ask saves it from the record', async () => {
    const store = createMemoryChargeStore();
    let down = true;
    const w = world({ a: { find: async () => snapshot('a', 'PAID'), read: async (id) => snapshot('a', 'PAID', id) } }, { charges: {
      ...store,
      create: async (row) => { if (down) throw new Error('database unavailable'); return store.create(row); },
    } });
    await w.left('STOPPED', LAST_STOPPED);
    const answer = await w.gateway.resolveAttempt(TENANT, ASK);
    expect(answer).toMatchObject({ answer: 'CANNOT_SAY', reason: 'CHARGE_NOT_SAVED', provider: 'a', message: expect.stringContaining('a_1') });
    expect(answer).toHaveProperty('error', expect.any(ChargeNotPersistedError));
    down = false;
    expect(await w.gateway.resolveAttempt(TENANT, ASK)).toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'a_1' } });
    expect(w.asked()).toEqual([`a find ${REFERENCE}`, 'a read a_1']);
    expect(w.charged()).toEqual([]);
  });
});

describe('resolveAttempt: a store that cannot be read', () => {
  it('X1: a failure to read the attempts throws, and the key is free again', async () => {
    let down = true;
    const w = world({ a: {} }, { attempts: {
      listByIdempotencyKey: async () => { if (down) throw new Error('ledger down'); return []; },
    } });
    await expect(w.gateway.resolveAttempt(TENANT, ASK)).rejects.toThrow('ledger down');
    down = false;
    expect(await w.gateway.resolveAttempt(TENANT, ASK)).toEqual({ answer: 'NO_ATTEMPT' });
    expect(w.charged()).toEqual([]);
  });
});

describe('resolveAttempt and charge share the lock of the key', () => {
  it('T11: an ask during a charge waits, then answers the charge it left', async () => {
    const wire = deferred<ChargeSnapshot>();
    const w = world({ a: { charge: () => wire.promise } });
    const charging = w.gateway.charge(TENANT, INPUT);
    const asking = w.gateway.resolveAttempt(TENANT, ASK);
    wire.resolve(snapshot('a', 'PAID'));
    const charge = await charging;
    expect(await asking).toEqual({ answer: 'CHARGE', charge });
    expect(w.asked()).toEqual([]);
    expect(w.charged()).toEqual(['a']);
  });

  it('T11: an ask during a charge that stops asks the provider itself', async () => {
    const wire = deferred<null>();
    const w = world({ a: {
      charge: async () => { await wire.promise; throw lostAnswer(); },
      find: inTurn(lostAnswer(), null),
    } });
    const charging = w.gateway.charge(TENANT, INPUT);
    const asking = w.gateway.resolveAttempt(TENANT, ASK);
    wire.resolve(null);
    await expect(charging).rejects.toBeInstanceOf(AmbiguousChargeError);
    expect(await asking).toEqual({ answer: 'NO_CHARGE' });
    expect(w.charged()).toEqual(['a']);
  });

  it('T11: charges during an ask wait, then share one walk of their own', async () => {
    const lookup = deferred<null>();
    const w = world({ a: { find: () => lookup.promise }, b: {} });
    await w.left('STOPPED', LAST_STOPPED);
    const asking = w.gateway.resolveAttempt(TENANT, ASK);
    const first = w.gateway.charge(TENANT, INPUT);
    const second = w.gateway.charge(TENANT, INPUT);
    await new Promise((done) => { setImmediate(done); });
    expect(w.asked()).toHaveLength(1);
    expect(w.charged()).toEqual([]);
    lookup.resolve(null);
    expect(await asking).toEqual({ answer: 'NO_CHARGE' });
    const charge = await first;
    expect(charge).toMatchObject({ provider: 'b', idempotencyKey: KEY });
    expect(await second).toBe(charge);
    expect(w.charged()).toEqual(['b']);
  });

  it('T11: a charge during an ask that finds the charge returns the stored one', async () => {
    const lookup = deferred<ChargeSnapshot>();
    const w = world({ a: { find: () => lookup.promise } });
    await w.left('STOPPED', LAST_STOPPED);
    const asking = w.gateway.resolveAttempt(TENANT, ASK);
    const charging = w.gateway.charge(TENANT, INPUT);
    lookup.resolve(snapshot('a', 'PAID'));
    const charge = await charging;
    expect(charge.providerChargeId).toBe('a_1');
    expect(await asking).toEqual({ answer: 'CHARGE', charge });
    expect(w.charged()).toEqual([]);
  });

  it('T11: a charge still runs after an ask that threw', async () => {
    const rows = deferred<null>();
    const read = inTurn<ChargeAttemptRecord[]>(new Error('ledger down'), []);
    const w = world({ a: {} }, { attempts: {
      listByIdempotencyKey: async () => { await rows.promise; return read(); },
    } });
    const asking = w.gateway.resolveAttempt(TENANT, ASK);
    const charging = w.gateway.charge(TENANT, INPUT);
    rows.resolve(null);
    await expect(asking).rejects.toThrow('ledger down');
    expect((await charging).provider).toBe('a');
    expect(w.charged()).toEqual(['a']);
  });

  it('T12: asks at the same time, also behind a charge, call the provider once', async () => {
    const wire = deferred<null>();
    const w = world({ a: {
      charge: async () => { await wire.promise; throw lostAnswer(); },
      find: inTurn(lostAnswer(), null),
    } });
    const charging = w.gateway.charge(TENANT, INPUT);
    const asks = [w.gateway.resolveAttempt(TENANT, ASK), w.gateway.resolveAttempt(TENANT, ASK)];
    wire.resolve(null);
    await expect(charging).rejects.toBeInstanceOf(AmbiguousChargeError);
    expect(await Promise.all(asks)).toEqual([{ answer: 'NO_CHARGE' }, { answer: 'NO_CHARGE' }]);
    expect(w.asked()).toHaveLength(2);
    expect(w.ledger.all().map((row) => row.outcome)).toEqual(['STOPPED', 'FAILED_OVER']);
    expect(w.charged()).toEqual(['a']);
  });

  it('T12: an ask that arrives while the second of two runs waits for that one', async () => {
    const lookup = deferred<null>();
    const steps = [async () => { throw lostAnswer(); }, () => lookup.promise];
    const w = world({ a: { find: async () => steps.shift()?.() ?? null } });
    await w.left('STOPPED', LAST_STOPPED);
    const first = w.gateway.resolveAttempt(TENANT, ASK);
    const second = w.gateway.resolveAttempt(TENANT, ASK);
    expect(await first).toMatchObject({ answer: 'CANNOT_SAY', reason: 'LOOKUP_FAILED' });
    await new Promise((done) => { setImmediate(done); });
    const third = w.gateway.resolveAttempt(TENANT, ASK);
    await new Promise((done) => { setImmediate(done); });
    expect(w.asked()).toHaveLength(2);
    lookup.resolve(null);
    expect(await Promise.all([second, third])).toEqual([{ answer: 'NO_CHARGE' }, { answer: 'NO_CHARGE' }]);
    expect(w.asked()).toHaveLength(2);
    expect(w.charged()).toEqual([]);
  });

  it('two charges at once still share one failed walk: the second never charges again', async () => {
    const wire = deferred<null>();
    const w = world({ a: { charge: async () => { await wire.promise; throw new Error('refused before it was sent'); } } });
    const both = Promise.allSettled([w.gateway.charge(TENANT, INPUT), w.gateway.charge(TENANT, INPUT)]);
    wire.resolve(null);
    const [first, second] = await both;
    expect(first).toMatchObject({ status: 'rejected' });
    expect(second).toEqual(first);
    expect(w.charged()).toEqual(['a']);
  });

  it.each([
    ['another merchant', OTHER_TENANT],
    ['the platform under the same id', { kind: 'PLATFORM', id: TENANT.id }],
  ] as [string, MerchantRef][])('the same key at %s does not wait', async (_name, merchant) => {
    const held = deferred<ChargeSnapshot>();
    const given = world({ a: { charge: () => held.promise } });
    const charging = given.gateway.charge(TENANT, INPUT);
    const order: string[] = [];
    const asking = given.gateway.resolveAttempt(merchant, ASK).then((answer) => { order.push(answer.answer); });
    await new Promise((done) => { setImmediate(done); });
    expect(order).toEqual(['NO_ATTEMPT']);
    held.resolve(snapshot('a', 'PAID'));
    await Promise.all([asking, charging]);
    expect(given.charged()).toEqual(['a']);
  });

  it('another key does not wait', async () => {
    const wire = deferred<ChargeSnapshot>();
    const w = world({ a: { charge: () => wire.promise } });
    const charging = w.gateway.charge(TENANT, INPUT);
    expect(await w.gateway.resolveAttempt(TENANT, { ...ASK, idempotencyKey: 'free' })).toEqual({ answer: 'NO_ATTEMPT' });
    wire.resolve(snapshot('a', 'PAID'));
    await charging;
    expect(w.charged()).toEqual(['a']);
  });
});
