/**
 * Debounced, race-safe lookup. A sequence id, bumped on every new query, keeps
 * a slow answer for a since-edited code from landing; a "last asked" marker
 * keeps a re-render from asking again. Editing away from a complete code
 * returns to `idle` and forgets the last query, so the same code typed again
 * is asked again (a failure is never kept past that). A newer query forgets it
 * too: its bump drops the last asked code's answer, so that code, typed back
 * before the newer one is even asked, has nothing coming and is asked again.
 */

import { useEffect, useRef, useState } from 'react';

import type { LookupResult, PostalAddress } from '../core/types';
import type { PostalCodeStatus } from './types';

interface LookupOptions {
  /** The code in the country's normal form. */
  readonly code: string;
  readonly complete: boolean;
  readonly disabled: boolean;
  readonly debounceMs: number;
  readonly lookup: (postalCode: string) => Promise<LookupResult>;
  readonly onFound: (address: PostalAddress) => void;
  /** A miss or a failure: the previous answer is taken back. */
  readonly onEmpty: () => void;
  /** The code is being asked about now: what the form holds is what the answer is weighed against. */
  readonly onAsk: () => void;
}

const FAILED: LookupResult = { status: 'failed', reason: 'network' };

/** Anything but a well-formed answer is a failure: the person types the address. */
function settle(answer: unknown): LookupResult {
  if (typeof answer !== 'object' || answer === null) return FAILED;
  const { status } = answer as { status?: unknown };
  if (status === 'found') {
    const { address } = answer as { address?: unknown };
    return typeof address === 'object' && address !== null ? (answer as LookupResult) : FAILED;
  }
  return status === 'notFound' || status === 'failed' ? (answer as LookupResult) : FAILED;
}

export function useLookup({ code, complete, disabled, debounceMs, lookup, onFound, onEmpty, onAsk }: LookupOptions): PostalCodeStatus {
  const [status, setStatus] = useState<PostalCodeStatus>('idle');
  const lastAskedRef = useRef('');
  const seqRef = useRef(0);
  // Read at call time, so an inline arrow from the host never re-runs the effect.
  const lookupRef = useRef(lookup);
  const foundRef = useRef(onFound);
  const emptyRef = useRef(onEmpty);
  const askRef = useRef(onAsk);
  lookupRef.current = lookup;
  foundRef.current = onFound;
  emptyRef.current = onEmpty;
  askRef.current = onAsk;

  useEffect(() => {
    if (!complete || disabled) {
      seqRef.current += 1;
      setStatus('idle');
      lastAskedRef.current = '';
      return;
    }
    if (lastAskedRef.current === code) return;

    const mine = (seqRef.current += 1);
    // The bump just dropped whatever the last asked code had coming.
    lastAskedRef.current = '';
    const handle = setTimeout(() => {
      lastAskedRef.current = code;
      setStatus('loading');
      askRef.current();
      void (async () => {
        // `Promise.resolve().then` also catches a lookup that throws
        // synchronously or returns something that is not a promise.
        const answer = await Promise.resolve()
          .then(() => lookupRef.current(code))
          .then(settle, () => FAILED);
        if (seqRef.current !== mine) return;
        setStatus(answer.status);
        if (answer.status === 'found') foundRef.current(answer.address);
        else emptyRef.current();
      })();
    }, debounceMs);

    return () => clearTimeout(handle);
  }, [code, complete, disabled, debounceMs]);

  return status;
}
