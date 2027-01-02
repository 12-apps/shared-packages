import { vi } from 'vitest';

import { createCycleCollector, type CollectionResult, type CycleCollectionDeps } from '../core/cycle-collection';
import type { CallMark } from '../core/cycle-mark';
import { createPaymentsGateway } from '../core/gateway';
import type { PaymentProviderAdapter } from '../core/provider';
import { defineProviders } from '../core/registry';
import type { ChargeSnapshot, MerchantRef } from '../core/types';
import { createMemoryAttemptLedger, createMemoryChargeStore, createMemoryCredentialStore } from '../memory';
import { createMemoryWebhookInbox } from '../memory-webhook-inbox';
import { PT_BR_STRIPE_COPY } from '../providers/pt-BR';
import { stripeProvider } from '../providers/stripe';
import { CREDS } from './lost-charge-world';
import { fakeStripe } from './stripe-http-fake';

/**
 * A HOST THAT MARKS ITS CYCLES (FUT-9789), written from the port's contract
 * alone, over the real collector, gateway and Stripe adapter. Each call is a
 * process of its own, so two of them really overlap and one can die half way.
 */

const PLATFORM: MerchantRef = { kind: 'PLATFORM', id: 'platform' };
const HOUR = 60 * 60_000;
const now = () => vi.getMockedSystemTime()!.getTime();

/** What becomes of one request to a provider. */
export type Fate =
  /** Charged, and answered. */
  | 'charged'
  | 'declined'
  /** The connection is refused: proven not charged, and a Pix goes to the next acquirer. */
  | 'refused'
  /** Charged; the answer is lost on the way. */
  | 'lost'
  /** Never arrived, and nobody can tell. */
  | 'vanished'
  /** Charged, and this process dies. */
  | 'dies'
  /** This process dies before the provider has it. */
  | 'dies-first'
  /** Charged, answered when `answer()` is called. */
  | 'slow'
  /** Declined, answered when `answer()` is called. */
  | 'slow-decline';

export type How = 'CARD' | 'PIX';

interface Row {
  id: string;
  pending: boolean;
  mark: CallMark | null;
  providerChargeId: string | null;
}

const never = () => new Promise<never>(() => undefined);
const failed = (code: string) => Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error(code), { code }) });
const unreachable = () => failed('UND_ERR_HEADERS_TIMEOUT');

/** Carry out the fate of a request: `take` is the provider taking the money. */
function fates() {
  const turn = { ahead: ['charged'] as Fate[], asked: '', parked: () => undefined as void };
  const waiting: Array<() => void> = [];
  const park = async (until: Promise<unknown>) => { turn.parked(); await until; };
  const gate = () => new Promise<void>((open) => waiting.push(open));
  return {
    waiting,
    /** One for each provider the call reaches (a provider asked again repeats its own); the last one stays. */
    next(all: Fate[]) { turn.ahead = [...all]; turn.asked = ''; },
    /** Resolves when the running call stops at a provider for good, or until `answer()`. */
    parking: () => new Promise<'parked'>((resolve) => { turn.parked = () => resolve('parked'); }),
    async meet<Answer>(provider: string, known: boolean, take: () => Answer | Promise<Answer>, refuse: () => Answer): Promise<Answer> {
      // A provider that knows the key answers what it did the first time.
      if (turn.asked && turn.asked !== provider && turn.ahead.length > 1) turn.ahead.shift();
      turn.asked = provider;
      const mine = turn.ahead[0]!;
      const declines = (mine === 'declined' || mine === 'slow-decline') && !known;
      if (mine === 'refused') throw failed('ECONNREFUSED');
      if (mine === 'vanished') throw unreachable();
      if (mine === 'dies-first') await park(never());
      const answer = declines ? refuse() : await take();
      if (mine === 'lost') throw unreachable();
      if (mine === 'dies') await park(never());
      if (mine === 'slow' || mine === 'slow-decline') await park(gate());
      return answer;
    },
  };
}

type Fates = ReturnType<typeof fates>;

/** The platform's other acquirer: cards and Pix, and a lookup with no time limit. */
function secondAcquirer(fate: Fates, made: ChargeSnapshot[], keys: string[], down: () => boolean): PaymentProviderAdapter {
  return {
    name: 'pagbank', displayName: 'pagbank', credentialSchema: [],
    capabilities: { methods: ['CARD', 'PIX'], savedCards: true, refunds: false, partialRefunds: false, splits: false, webhooks: true, tokenization: 'PUBLIC_KEY' },
    verifyCredentials: async () => ({ ok: true }),
    createCharge(input) {
      const snapshot = (status: ChargeSnapshot['status']): ChargeSnapshot =>
        ({ provider: 'pagbank', providerChargeId: `pb_${input.reference}`, status, amount: input.amount, method: input.method });
      const known = keys.indexOf(input.reference);
      return fate.meet('pagbank', known >= 0, () => {
        if (known >= 0) return made[known]!;
        keys.push(input.reference);
        made.push(snapshot('PAID'));
        return made.at(-1)!;
      }, () => snapshot('DECLINED'));
    },
    getCharge: async (id) => made.find((one) => one.providerChargeId === id)!,
    findChargeByReference: async (reference) => {
      if (down()) throw unreachable();
      return made[keys.indexOf(reference)] ?? null;
    },
    webhook: { verify: async () => true, parse: async () => [] },
    clientConfig: () => ({ provider: 'pagbank', tokenization: 'PUBLIC_KEY' }),
  };
}

export function markedHost({ marks = true }: { marks?: boolean } = {}) {
  const stripe = fakeStripe();
  stripe.recover();
  const inner = globalThis.fetch;
  const fate = fates();
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    if (init.method !== 'POST') return inner(url, init);
    const key = new Headers(init.headers).get('idempotency-key');
    return fate.meet('stripe', stripe.intents.some((one) => one.key === key), () => inner(url, init), () =>
      new Response(JSON.stringify({ error: { type: 'card_error', code: 'card_declined', message: 'no' } }), { status: 402 }));
  });

  // The adapter waits between its own tries of a refused connection: no test needs that time.
  vi.stubGlobal('setTimeout', (run: () => void) => setImmediate(run));

  const second: ChargeSnapshot[] = [];
  const secondKeys: string[] = [];
  const credentials = createMemoryCredentialStore();
  credentials.set(PLATFORM, 'stripe', CREDS);
  credentials.set(PLATFORM, 'pagbank', CREDS);
  const charges = createMemoryChargeStore();
  const ledger = createMemoryAttemptLedger();
  const rows: Row[] = [{ id: 'cycle-1', pending: true, mark: null, providerChargeId: null }];
  const row = () => rows[rows.length - 1]!;
  /** `acceptedUnknown` is the owner's rule: after an hour with no answer, a plan change goes through. */
  const host = { head: 'stripe', acceptedUnknown: false };

  /** A process of its own: no memory is shared, only the stores. */
  const boot = () => createPaymentsGateway({
    providers: defineProviders({
      stripe: stripeProvider(PT_BR_STRIPE_COPY),
      pagbank: secondAcquirer(fate, second, secondKeys, () => stripe.state.listDown),
    }),
    credentials, charges, webhooks: createMemoryWebhookInbox(), attempts: ledger,
  });

  const isLive = (mark: CallMark) => now() - mark.lastCallAt.getTime() < HOUR;
  const same = (a: CallMark | null, b: CallMark) =>
    a?.firstCallAt.getTime() === b.firstCallAt.getTime() && a.lastCallAt.getTime() === b.lastCallAt.getTime();

  const cycles: CycleCollectionDeps['cycles'] = {
    async read(id) {
      const found = rows.find((one) => one.id === id)!;
      if (!found.pending) return 'settled';
      return {
        cycle: { id, groupId: 'sub-1', amount: { amountCents: 9900, currency: 'BRL' }, customer: { name: 'Acme', email: 'fin@acme.example' } },
        providerChargeId: found.providerChargeId,
      };
    },
    async recordRaised(id, charge) { rows.find((one) => one.id === id)!.providerChargeId = charge.providerChargeId; },
    ...(marks ? {
      calls: {
        async mark(id, providers) {
          const found = rows.find((one) => one.id === id)!;
          if (!found.pending || found.providerChargeId) return 'no-longer-open';
          const there = found.mark;
          if (there && (!isLive(there) || !providers.every((one) => there.providers.includes(one)))) return 'being-processed';
          const last = there ? Math.max(now(), there.lastCallAt.getTime() + 1) : now();
          found.mark = {
            providers: [...new Set([...(there?.providers ?? []), ...providers])],
            firstCallAt: there?.firstCallAt ?? new Date(last), lastCallAt: new Date(last),
          };
          return found.mark;
        },
        async clear(id, mark) {
          const found = rows.find((one) => one.id === id)!;
          if (same(found.mark, mark)) found.mark = null;
        },
      },
    } : {}),
  };

  const ask = (one: Row) =>
    boot().resolveAttempt!(PLATFORM, { idempotencyKey: one.id, reference: one.id, ...(one.mark ? { calls: one.mark } : {}) });

  /** A new row is a new key: only while the old one is untouched since it was read. */
  function replace(one: Row, seen: CallMark | null): boolean {
    if (!one.pending || one.providerChargeId || one.mark !== seen) return false;
    one.pending = false;
    rows.push({ id: `cycle-${rows.length + 1}`, pending: true, mark: null, providerChargeId: null });
    return true;
  }

  /** What is known of the row's earlier calls: may it be charged or replaced? */
  async function settle(one: Row): Promise<'free' | 'declined' | 'charged' | 'unknown'> {
    const seen = one.mark;
    const said = await ask(one);
    if (said.answer === 'CANNOT_SAY') return 'unknown';
    if (said.answer !== 'CHARGE') {
      if (one.mark === seen) one.mark = null;
      return 'free';
    }
    if (said.charge.snapshot.status === 'DECLINED') return 'declined';
    one.providerChargeId = said.charge.providerChargeId;
    return 'charged';
  }

  /** A mark over an hour old is asked about before a new charge; a word is why there is none. */
  async function askOldMark(one: Row): Promise<string | null> {
    if (!one.mark || isLive(one.mark)) return null;
    const seen = one.mark;
    const known = await settle(one);
    if (known === 'unknown' || known === 'charged') return known;
    return known === 'declined' && !replace(one, seen) ? 'moved' : null;
  }

  async function pay(how: How): Promise<string> {
    const stopped = await askOldMark(row());
    if (stopped) return stopped;
    const one = row();
    const collector = createCycleCollector({
      gateway: boot(), cycles, merchant: PLATFORM, enabled: async () => true,
      credentials: { defaultProvider: async () => host.head },
      instruments: async () => ({ instrument: { provider: host.head, providerInstrumentId: `pm_${host.head}` }, hasAny: true }),
    });
    const collected: CollectionResult | string = await (how === 'PIX' ? collector.collectByPush(one.id) : collector.collectByCard(one.id))
      .catch((error: Error) => error.name);
    if (typeof collected === 'string') return collected;
    // A declined card frees the row for a new try, unless another call may still be running.
    if (collected.snapshot?.status === 'DECLINED') return replace(one, null) ? 'declined' : 'declined, kept';
    return collected.skipped ?? 'charged';
  }

  async function changePlan(): Promise<string> {
    const one = row();
    if (one.providerChargeId) return 'charged';
    if (one.mark && isLive(one.mark)) return 'being-processed';
    const seen = one.mark;
    const known = await settle(one);
    if (known === 'charged') return known;
    if (!replace(one, known === 'free' ? null : seen)) return 'moved';
    if (known === 'unknown') host.acceptedUnknown = true;
    return `changed (${known})`;
  }

  return {
    row, stripe, ledger, charges, second, changePlan,
    /** Pay, until the call ends or its process stops at the provider. */
    pay(one: Fate | Fate[], how: How = 'CARD'): Promise<string> {
      fate.next([one].flat());
      const parked = fate.parking();
      return Promise.race([pay(how), parked]);
    },
    /** The oldest slow call gets its answer. */
    async answer(): Promise<void> {
      fate.waiting.shift()?.();
      // Its own promise was raced away: let everything it still does in memory finish.
      for (let turn = 0; turn < 20; turn += 1) await new Promise((resolve) => setImmediate(resolve));
    },
    isWaiting: () => fate.waiting.length > 0,
    switchAcquirer() { host.head = host.head === 'stripe' ? 'pagbank' : 'stripe'; },
    lookupsDown(down: boolean) { stripe.state.listDown = down; },
    /** The keys money was taken under: two are two payments of one debt. */
    chargedKeys: () => [...new Set([...stripe.intents.map((one) => one.key!), ...secondKeys])],
    taken: () => stripe.intents.length + second.length,
    acceptedUnknown: () => host.acceptedUnknown,
  };
}
