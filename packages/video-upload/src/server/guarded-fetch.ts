import type { IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { Readable } from 'node:stream';

import {
  createPublicOnlyLookup,
  isNonPublicAddress,
} from '@12-apps/shared-helpers/requests/public-address';

import type { VideoSourceFetch } from './ports';

/** The source's host is, or resolves to, a private address. */
export class SourceNotPublicError extends Error {
  constructor() {
    super('The source URL reaches a non-public address.');
    this.name = 'SourceNotPublicError';
  }
}

/** What the fetch is built from; the defaults are the production ones. */
interface GuardedFetchDeps {
  /** Default `node:https`'s `request`. */
  request?: typeof httpsRequest;
  /** The socket's DNS lookup. Default: one that refuses a non-public address. */
  lookup?: LookupFunction;
}

/** The answers a `Response` may not carry a body for. */
const NULL_BODY = new Set([204, 205, 304]);

/** The headers the download reads. */
const READ_HEADERS = ['content-length', 'content-type', 'location'] as const;

function toResponse(res: IncomingMessage): Response {
  const status = res.statusCode ?? 0;
  const headers = new Headers();
  for (const name of READ_HEADERS) {
    const value = res.headers[name];
    if (value !== undefined) headers.set(name, value);
  }
  if (NULL_BODY.has(status)) {
    res.resume();
    return new Response(null, { status, headers });
  }
  return new Response(Readable.toWeb(res) as ReadableStream<Uint8Array>, { status, headers });
}

/**
 * One https GET of an address a caller chose, that cannot reach a private one.
 *
 * Not the global `fetch`, because the check has to hold for the address actually
 * dialled: a name can answer a public address to a check and a private one to
 * the connection. Here the check IS the socket's lookup. Two cases skip a
 * lookup, and both are closed: a host that is already an address is judged
 * before the request, and `agent: false` keeps a pooled socket from being
 * reused. `node:https` follows no redirect; each hop comes back through here.
 */
export function createGuardedFetch(deps: GuardedFetchDeps = {}): VideoSourceFetch {
  const request = deps.request ?? httpsRequest;
  const lookup = deps.lookup ?? createPublicOnlyLookup(() => new SourceNotPublicError());
  return (url, { signal }) =>
    new Promise((resolve, reject) => {
      const host = url.hostname.replace(/^\[|\]$/g, '');
      if (isIP(host) !== 0 && isNonPublicAddress(host)) {
        reject(new SourceNotPublicError());
        return;
      }
      const req = request(
        url,
        { method: 'GET', headers: { accept: '*/*', 'accept-encoding': 'identity' }, lookup, agent: false, signal },
        (res) => {
          try {
            resolve(toResponse(res));
          } catch (error) {
            // A status no `Response` can carry. Thrown here it would be uncaught.
            res.destroy();
            reject(error);
          }
        },
      );
      req.on('error', reject);
      req.end();
    });
}
