import { createServer, request as httpRequest, type RequestListener, type Server } from 'node:http';
import type { request as httpsRequest } from 'node:https';
import type { AddressInfo, LookupFunction } from 'node:net';

import { createPublicOnlyLookup } from '@12-apps/shared-helpers/requests/public-address';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MP4_H264 } from '../../__tests__/fixtures';
import { SourceNotPublicError, createGuardedFetch } from '../guarded-fetch';
import { downloadSource, type SourceDownload } from '../source';

/**
 * The download over real sockets. A local HTTP server stands in for the video's
 * host; the production request options are kept, with only the scheme swapped and
 * the one name `video.test` resolved to it.
 */

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map((server) => {
      server.closeAllConnections();
      return new Promise((done) => server.close(done));
    }),
  );
});

/** Serve `handler`; answers `https://video.test:<port>`. */
async function serve(handler: RequestListener): Promise<string> {
  const server = createServer(handler);
  servers.push(server);
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  return `https://video.test:${(server.address() as AddressInfo).port}`;
}

const publicOnly = createPublicOnlyLookup(() => new SourceNotPublicError());

const lookup: LookupFunction = (hostname, options, callback) => {
  if (hostname !== 'video.test') {
    publicOnly(hostname, options, callback);
    return;
  }
  const address = { address: '127.0.0.1', family: 4 };
  if (options.all) callback(null, [address] as never, 4);
  else callback(null, address.address, address.family);
};

const overHttp = ((url: URL, ...rest: [object, never]) =>
  httpRequest(new URL(url.href.replace('https:', 'http:')), ...rest)) as unknown as typeof httpsRequest;

const guarded = createGuardedFetch({ request: overHttp, lookup });

function download(url: string, timeoutMs = 2000): Promise<SourceDownload> {
  return downloadSource({ fetch: guarded, timeoutMs, maxBytes: 1024 }, url);
}

describe('downloadSource', () => {
  it('reads a public https file, following redirects to it', async () => {
    const base = await serve((req, res) => {
      if (req.url === '/v') res.end(MP4_H264);
      else res.writeHead(302, { location: '/v' }).end('moved');
    });
    expect(await download(`${base}/v`)).toEqual({ ok: true, bytes: MP4_H264 });
    expect(await download(`${base}/short`)).toEqual({ ok: true, bytes: MP4_H264 });
  });

  it.each(['http://video.test/v.mp4', 'ftp://video.test/v', 'video.test/v', '', 'https://user:pw@video.test/v'])(
    'refuses %j as not a complete https link',
    async (url) => {
      expect(await download(url)).toEqual({ ok: false, problem: 'source_not_https' });
    },
  );

  it.each([
    'https://127.0.0.1/v',
    'https://169.254.169.254/latest',
    'https://2130706433/v',
    'https://[::1]/v',
    'https://[::ffff:10.0.0.1]/v',
    'https://localhost/v',
  ])('refuses %s as a private address', async (url) => {
    expect(await download(url)).toEqual({ ok: false, problem: 'source_not_public' });
  });

  it.each([
    'https://10.0.0.1/v',
    'https://localhost/v',
    'https://[::1]/v',
    'http://video.test/v',
    'https://user:pw@video.test/v',
  ])('refuses a redirect to %s', async (location) => {
    const base = await serve((_req, res) => res.writeHead(302, { location }).end());
    expect(await download(base)).toEqual({ ok: false, problem: 'source_redirect_refused' });
  });

  it('refuses a body over the cap, declared or streamed, and hangs up on it', async () => {
    const declared = await serve((_req, res) => res.writeHead(200, { 'content-length': '2048' }).flushHeaders());
    expect(await download(declared)).toEqual({ ok: false, problem: 'too_large' });

    const hungUp = vi.fn();
    const streamed = await serve((_req, res) => {
      res.on('close', hungUp);
      const more = (): void => {
        while (!res.destroyed && res.write(new Uint8Array(512)));
      };
      res.on('drain', more);
      more();
    });
    expect(await download(streamed)).toEqual({ ok: false, problem: 'too_large' });
    await vi.waitFor(() => expect(hungUp).toHaveBeenCalled());
  });

  it('refuses a source that is too slow to answer, or to finish', async () => {
    const silent = await serve(() => undefined);
    const stalled = await serve((_req, res) => void res.write(MP4_H264));
    for (const url of [silent, stalled]) {
      expect(await download(url, 100)).toEqual({ ok: false, problem: 'source_timeout' });
    }
  });

  it('refuses a source that answers with no file', async () => {
    const broken = await serve((req, res) => {
      if (req.url === '/loop') res.writeHead(302, { location: '/loop' }).end();
      else if (req.url === '/cut') {
        res.writeHead(200, { 'content-length': '100' });
        res.write('x', () => res.destroy());
      } else res.writeHead(404).end();
    });
    for (const path of ['/loop', '/cut', '/missing']) {
      expect(await download(`${broken}${path}`)).toEqual({ ok: false, problem: 'source_unavailable' });
    }
    expect(await download('https://no-such-host.invalid/v')).toEqual({ ok: false, problem: 'source_unavailable' });
  });

  it('survives an answer no Response can carry', async () => {
    const odd = await serve((_req, res) => res.writeHead(999).end());
    expect(await download(odd)).toMatchObject({ ok: false, problem: 'source_unavailable' });
  });

  it('knows its own refusal through a wrapper, and reports a defect of one', async () => {
    const deps = { timeoutMs: 1000, maxBytes: 1024 };
    const wrapped = await downloadSource(
      { ...deps, fetch: () => Promise.reject(new Error('recorded', { cause: new SourceNotPublicError() })) },
      'https://video.test/v',
    );
    expect(wrapped).toEqual({ ok: false, problem: 'source_not_public' });
    const defect = new TypeError('undefined is not a function');
    expect(await downloadSource({ ...deps, fetch: () => Promise.reject(defect) }, 'https://video.test/v')).toEqual({
      ok: false,
      problem: 'source_unavailable',
      unexpected: defect,
    });
  });
});

describe('createGuardedFetch', () => {
  it('dials a fresh socket through the address check', async () => {
    const request = vi.fn((_url: URL, options: { agent: unknown; lookup: LookupFunction }) => {
      expect(options.agent).toBe(false);
      return httpRequest({ host: 'localhost', port: 9, lookup: options.lookup, agent: false });
    });
    const production = createGuardedFetch({ request: request as never });
    await expect(production(new URL('https://a.example/v'), { signal: new AbortController().signal })).rejects.toThrow(
      SourceNotPublicError,
    );
  });
});
