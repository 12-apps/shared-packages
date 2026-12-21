import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import type { LookupFunction } from 'node:net';

import { isNonPublicAddress } from './address';

/**
 * A `dns.lookup` that refuses the connection when ANY address the name resolves
 * to is non-public, failing it with `refusal()`. Pass it as the `lookup` of the
 * request itself: it is then the socket's own lookup, so the address checked is
 * the address dialled, and a name that answers a public address to a pre-check
 * and a private one to the connection (DNS rebinding) still cannot reach the
 * private one.
 *
 * Two things stay with the caller. Node never calls a lookup for a host that is
 * already an IP address, so a URL whose host is one is judged with
 * `isNonPublicAddress` first. And the request needs `agent: false`: a pooled
 * socket is reused without a lookup.
 */
export function createPublicOnlyLookup(refusal: () => Error): LookupFunction {
  return (hostname, options, callback) => {
    dnsLookup(hostname, { ...options, all: true, verbatim: true }, (error, addresses) => {
      if (error) {
        callback(error, '', 0);
        return;
      }
      const list = addresses as unknown as LookupAddress[];
      const first = list[0];
      if (!first || list.some(entry => isNonPublicAddress(entry.address))) {
        callback(refusal(), '', 0);
        return;
      }
      if (options.all) {
        (callback as unknown as (err: null, all: LookupAddress[]) => void)(null, list);
        return;
      }
      callback(null, first.address, first.family);
    });
  };
}
