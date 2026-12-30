import { afterEach, describe, expect, it, vi } from 'vitest';
import { itauProvider } from '../providers/itau';
import { pagbankProvider } from '../providers/pagbank';
import { PT_BR_ITAU_COPY, PT_BR_PAGBANK_COPY } from '../providers/pt-BR';

/**
 * An attempt holds its claim for 120 s and its provider calls stop at 90 s, so a second cancel never overlaps a
 * live one (FUT-8466). That holds only while every request of a refund carries the attempt's signal.
 */
const CAPTURE = 7_100;

describe('The time limit of an attempt reaches the provider on every refund', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Answers by URL and method, and keeps each request's signal. */
  function stubFetch(answer: (url: string, method: string) => unknown) {
    const requests: { call: string; signal: AbortSignal | null }[] = [];
    vi.stubGlobal('fetch', async (url: string | URL, init: RequestInit = {}) => {
      const method = init.method ?? 'GET';
      requests.push({ call: `${method} ${new URL(String(url)).pathname}`, signal: init.signal ?? null });
      return new Response(JSON.stringify(answer(String(url), method)), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    return requests;
  }
  /** The calls our own limit does not stop. */
  async function unlimited(requests: ReturnType<typeof stubFetch>, refund: (signal: AbortSignal) => Promise<unknown>) {
    const limit = new AbortController();
    await refund(limit.signal);
    expect(requests.length).toBeGreaterThan(1);
    limit.abort();
    return requests.filter(({ signal }) => !signal?.aborted).map(({ call }) => call);
  }
  const part = { amount: { amountCents: 1_000, currency: 'BRL' as const } };

  it.each([['the whole', {}], ['a part', part]] as const)('Itaú, %s: the token, the read and the devolução', async (_name, amount) => {
    const requests = stubFetch((url, method) => {
      if (url.includes('/api/jwt')) return { access_token: 'token' };
      if (method === 'PUT') return { id: 'D1', status: 'EM_PROCESSAMENTO', valor: '10.00' };
      return { txid: 'TX1', status: 'CONCLUIDA', valor: { original: '71.00' }, pix: [{ endToEndId: 'E1', valor: '71.00' }] };
    });
    const creds = { environment: 'SANDBOX' as const, fields: { clientId: 'c', clientSecret: 's', pixKey: 'loja@example.com' } };
    const refund = (signal: AbortSignal) => itauProvider(PT_BR_ITAU_COPY).refund!({ providerChargeId: 'TX1', ...amount, signal }, creds);
    expect(await unlimited(requests, refund)).toEqual([]);
  });

  it.each([['[control] the whole', {}], ['a part', part]] as const)('PagBank, %s: the read and the cancel', async (_name, amount) => {
    const charge = (status: string, refunded: number) => ({
      id: 'CHAR_1',
      status,
      amount: { value: CAPTURE, currency: 'BRL', summary: { total: CAPTURE, paid: CAPTURE, refunded } },
      payment_method: { type: 'CREDIT_CARD' },
    });
    const requests = stubFetch((_url, method) => {
      if (method === 'GET') return charge('PAID', 0);
      return 'amount' in amount ? charge('PAID', 1_000) : charge('CANCELED', CAPTURE);
    });
    const creds = { environment: 'SANDBOX' as const, fields: { token: 't', webhookToken: 'w' } };
    const refund = (signal: AbortSignal) => pagbankProvider(PT_BR_PAGBANK_COPY).refund!({ providerChargeId: 'CHAR_1', ...amount, signal }, creds);
    expect(await unlimited(requests, refund)).toEqual([]);
  });
});
