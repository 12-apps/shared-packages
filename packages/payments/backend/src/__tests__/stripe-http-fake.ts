import { vi } from 'vitest';

/**
 * Stripe's HTTP, and nothing else, faked (FUT-9790): the adapter under test is
 * the real one. A POST takes the money, once per idempotency key. The list
 * honours `created[gte]`, `created[lte]`, `limit` and `starting_after`, newest
 * first, as the real one does: a lookup that asks for the wrong window, or
 * stops half way through it, gets the wrong answer here too.
 */

interface FakeIntent {
  id: string;
  created: number;
  key: string | null;
  metadata: { reference: string | null };
  status: string;
  amount: number;
  currency: string;
  payment_method_types: string[];
}

function lostAnswer(): Error {
  return Object.assign(new TypeError('fetch failed'), {
    cause: Object.assign(new Error('headers timeout'), { code: 'UND_ERR_HEADERS_TIMEOUT' }),
  });
}

/** The test's own clock: it must have faked the date. */
const now = (): number => vi.getMockedSystemTime()!.getTime();

const json = (body: unknown): Response =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

export function fakeStripe() {
  const intents: FakeIntent[] = [];
  const refunded: string[] = [];
  const windows: Array<{ gte: number; lte: number }> = [];
  const state = {
    loseAnswers: true, listDown: true, answerTakesMinutes: 0, pageTakesSeconds: 0,
    /** How long after the request came Stripe stamps the charge. */
    stampedMinutesLater: 0,
    /** Lists only what was made by now, for a store that goes on selling while it is read. */
    listsOnlyPast: false,
  };

  function add(reference: string | null, created: number, key: string | null, amount = 9900): FakeIntent {
    const intent = {
      id: `pi_${intents.length + 1}`, created, key, metadata: { reference },
      status: 'succeeded', amount, currency: 'brl', payment_method_types: ['card'],
    };
    intents.push(intent);
    return intent;
  }

  function create(init: RequestInit): Response {
    const body = new URLSearchParams(String(init.body));
    const key = new Headers(init.headers).get('idempotency-key');
    const intent = intents.find((one) => one.key === key)
      ?? add(body.get('metadata[reference]'), Math.floor(now() / 1000) + state.stampedMinutesLater * 60, key, Number(body.get('amount')));
    if (!state.loseAnswers) return json(intent);
    vi.setSystemTime(now() + state.answerTakesMinutes * 60_000);
    throw lostAnswer();
  }

  function list(query: URLSearchParams): Response {
    if (state.listDown) throw lostAnswer();
    vi.setSystemTime(now() + state.pageTakesSeconds * 1000);
    const gte = Number(query.get('created[gte]') ?? 0);
    const lte = Number(query.get('created[lte]') ?? Number.MAX_SAFE_INTEGER);
    windows.push({ gte, lte });
    const newest = state.listsOnlyPast ? Math.min(lte, Math.floor(now() / 1000)) : lte;
    const inWindow = intents
      .filter((one) => one.created >= gte && one.created <= newest)
      .sort((a, b) => b.created - a.created);
    const start = inWindow.findIndex((one) => one.id === query.get('starting_after')) + 1;
    const end = start + Number(query.get('limit') ?? 10);
    return json({ data: inWindow.slice(start, end), has_more: inWindow.length > end });
  }

  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname === '/v1/refunds') {
      refunded.push(new URLSearchParams(String(init.body)).get('payment_intent') ?? '');
      return json({ id: `re_${refunded.length}`, status: 'succeeded' });
    }
    return init.method === 'POST' ? create(init) : list(searchParams);
  });

  return {
    intents, refunded, windows, state,
    /** Another buyer's charge, or one Stripe stamped at a time of its own. */
    add,
    /** Stripe answers again, creates and lists alike. */
    recover() {
      state.loseAnswers = false;
      state.listDown = false;
    },
  };
}
