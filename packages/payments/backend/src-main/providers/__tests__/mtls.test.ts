import { X509Certificate } from 'node:crypto';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import type { TLSSocket } from 'node:tls';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { ProviderRequestError } from '../../core/errors';
import { installProviderTransport } from '../../core/provider-transport';
import { providerFetch } from '../http';
import { identityProblem, mtlsTransport } from '../mtls';
import { selfSignedIdentity } from './pki';

/**
 * The mTLS transport against a REAL TLS server that demands a client
 * certificate — the one thing a stubbed `fetch` can never prove. The server
 * trusts exactly one client identity; the client trusts exactly the server's.
 */

const SERVER = selfSignedIdentity('localhost');
const MERCHANT = selfSignedIdentity('merchant-a');
const STRANGER = selfSignedIdentity('merchant-b');

/** A server that answers with the CN of the certificate the caller presented, plus what it was sent. */
async function mutualTlsServer(status: number): Promise<{ server: Server; url: string }> {
  const server = createServer(
    { cert: SERVER.cert, key: SERVER.key, ca: MERCHANT.cert, requestCert: true, rejectUnauthorized: true },
    (req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        const peer = (req.socket as TLSSocket).getPeerCertificate();
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ cn: peer.subject?.CN, method: req.method, body: Buffer.concat(chunks).toString('utf8') }));
      });
    },
  );
  // No host: bound dual-stack, so `localhost` reaches it whether it resolves to
  // 127.0.0.1 or ::1 — the name must match the server certificate's SAN.
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  return { server, url: `https://localhost:${port}/pix` };
}

function close(server: Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

describe('mtlsTransport', () => {
  it('presents the merchant certificate, and the server sees exactly that identity', async () => {
    const { server, url } = await mutualTlsServer(200);
    try {
      const answer = await providerFetch<{ cn: string; method: string; body: string }>(
        'itau',
        'probe',
        url,
        { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{"valor":"1.00"}' },
        mtlsTransport(MERCHANT, { ca: SERVER.cert }),
      );
      expect(answer).toEqual({ cn: 'merchant-a', method: 'PUT', body: '{"valor":"1.00"}' });
    } finally {
      await close(server);
    }
  });

  it('is refused at the handshake with a certificate the server does not trust', async () => {
    const { server, url } = await mutualTlsServer(200);
    try {
      const failure: { code?: string } = await providerFetch<{ code?: string }>(
        'itau',
        'probe',
        url,
        { method: 'GET', headers: {} },
        mtlsTransport(STRANGER, { ca: SERVER.cert }),
      ).catch((error: unknown) => error as { code?: string });
      // A reset during the handshake (or a TLS alert naming the certificate):
      // the shape `itau.ts` reads as "certificate refused", never a response.
      expect(String(failure.code)).toMatch(/^(ECONNRESET|ERR_SSL_)/);
    } finally {
      await close(server);
    }
  });

  it('maps a non-2xx answer through the shared error path, status intact', async () => {
    const { server, url } = await mutualTlsServer(403);
    try {
      const failure = await providerFetch('itau', 'probe', url, { method: 'GET', headers: {} }, mtlsTransport(MERCHANT, { ca: SERVER.cert })).catch(
        (error: unknown) => error,
      );
      expect(failure).toBeInstanceOf(ProviderRequestError);
      expect((failure as ProviderRequestError).options.httpStatus).toBe(403);
    } finally {
      await close(server);
    }
  });
});

describe('mtlsTransport — through a host-installed transport (FUT-6126)', () => {
  afterEach(() => installProviderTransport(null));

  it('hands the request to the transport, and its wire still presents the merchant certificate', async () => {
    const { server, url } = await mutualTlsServer(200);
    const send = vi.fn((target: string, init: { method?: string }, wire: (u: string, i: typeof init) => Promise<Response>) => wire(target, init));
    installProviderTransport({ send });
    try {
      const answer = await providerFetch<{ cn: string; method: string }>(
        'itau',
        'probe',
        url,
        { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{"valor":"1.00"}' },
        mtlsTransport(MERCHANT, { ca: SERVER.cert }),
      );
      expect(send).toHaveBeenCalledTimes(1);
      expect(send.mock.calls[0]?.[0]).toBe(url);
      expect(answer).toMatchObject({ cn: 'merchant-a', method: 'PUT' });
    } finally {
      await close(server);
    }
  });
});

describe('mtlsTransport — a transport that retries itself (review N6)', () => {
  afterEach(() => installProviderTransport(null));

  it('makes ONE attempt on a refused connection: the package retry hands over', async () => {
    const closed = createServer();
    await new Promise<void>((resolve) => closed.listen(0, resolve));
    const { port } = closed.address() as AddressInfo;
    await close(closed);
    const send = vi.fn((target: string, init: { method?: string }, wire: (u: string, i: typeof init) => Promise<Response>) => wire(target, init));
    installProviderTransport({ send, retries: true });

    const failure = (await providerFetch(
      'itau',
      'probe',
      `https://localhost:${port}/pix`,
      { method: 'PUT', headers: {}, body: '{}' },
      mtlsTransport(MERCHANT, { ca: SERVER.cert }),
    ).catch((error: unknown) => error)) as { cause?: { code?: string }; code?: string };

    expect(send).toHaveBeenCalledTimes(1);
    expect(failure.code ?? failure.cause?.code).toBe('ECONNREFUSED');
  });
});

describe('mtlsTransport — abort', () => {
  it('destroys the socket when the signal fires', async () => {
    // A slow that accepts the request and never answers it.
    const slow = createServer({ cert: SERVER.cert, key: SERVER.key, ca: MERCHANT.cert, requestCert: true, rejectUnauthorized: true });
    const held = new Promise<TLSSocket>((resolve) => slow.once('request', (req) => resolve(req.socket as TLSSocket)));
    await new Promise<void>((resolve) => slow.listen(0, resolve));
    const { port } = slow.address() as AddressInfo;
    try {
      const controller = new AbortController();
      const pending = mtlsTransport(MERCHANT, { ca: SERVER.cert })(`https://localhost:${port}/slow`, {
        method: 'POST',
        headers: {},
        body: '{}',
        signal: controller.signal,
      }).then(
        () => null,
        (error: unknown) => error as { name?: string },
      );
      const socket = await held;
      const closed = new Promise<void>((resolve) => socket.once('close', () => resolve()));
      controller.abort();
      expect((await pending)?.name).toBe('AbortError');
      // The slow sees the connection go — nothing is left holding it.
      await closed;
    } finally {
      await close(slow);
    }
  });
});

describe('identityProblem', () => {
  it('accepts a certificate with its own key', () => {
    expect(identityProblem(MERCHANT)).toBeNull();
  });

  it('names a key that belongs to another certificate', () => {
    expect(identityProblem({ cert: MERCHANT.cert, key: STRANGER.key })).toBe('MISMATCH');
  });

  it('names a certificate outside its validity window', () => {
    // Relative to the certificate's own window, so the clock never matters.
    const window = new X509Certificate(MERCHANT.cert);
    const dayMs = 24 * 3600 * 1000;
    expect(identityProblem(MERCHANT, new Date(window.validTo).getTime() + dayMs)).toBe('EXPIRED');
    expect(identityProblem(MERCHANT, new Date(window.validFrom).getTime() - dayMs)).toBe('NOT_YET_VALID');
  });

  it('names a truncated paste as unreadable', () => {
    expect(identityProblem({ cert: MERCHANT.cert.slice(0, 80), key: MERCHANT.key })).toBe('INVALID');
  });
});
