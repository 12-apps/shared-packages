/**
 * A refused write keeps what the server answered (FUT-3137).
 *
 * The forms show `error`; a host that recognises the answer — a plan denial
 * it can sell an upgrade for — needs the status and the body beside it, which
 * the transport used to drop.
 */
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { httpRbacTransport, RbacHttpError } from '../transport';

function answering(status: number, body: unknown): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
}

describe('httpRbacTransport.send', () => {
  it("keeps a refusal's status and body beside its sentence", async () => {
    const body = { error: 'Sem vagas.', code: 'quota_exceeded', feature: 'team.seats' };
    answering(402, body);

    const result = await httpRbacTransport('Falhou.').send('/team', 'POST', { email: 'a@b.c' });

    expect(result).toEqual({ ok: false, error: 'Sem vagas.', status: 402, body });
  });

  it("falls back to the host's sentence and still reports the status", async () => {
    answering(500, {});

    const result = await httpRbacTransport('Falhou.').send('/team', 'POST');

    expect(result).toEqual({ ok: false, error: 'Falhou.', status: 500, body: {} });
  });

  it('a request that never reached the server carries no status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('offline');
      }),
    );
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });

    const result = await httpRbacTransport('Falhou.').send('/team', 'POST');

    expect(result).toEqual({ ok: false, error: 'Falhou.' });
  });

  it('a success is unchanged', async () => {
    answering(200, { data: { status: 'added' } });

    const result = await httpRbacTransport('Falhou.').send('/team', 'POST');

    expect(result).toEqual({ ok: true, data: { status: 'added' } });
  });
});

describe('httpRbacTransport.get', () => {
  it('a refused read rejects with its status, and the message it always had (FUT-8315)', async () => {
    answering(402, { error: 'Plano.' });

    const read = httpRbacTransport('Falhou.').get('/store-chain');

    await expect(read).rejects.toBeInstanceOf(RbacHttpError);
    await expect(read).rejects.toMatchObject({ status: 402, message: 'HTTP 402 for /store-chain' });
  });
});
