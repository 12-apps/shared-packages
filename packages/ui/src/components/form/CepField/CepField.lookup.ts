import { useEffect, useRef, useState } from 'react';

import type { CepAddress, CepLookupStatus } from './CepField.base';

/**
 * THE LOOKUP BOTH RENDERERS RUN: no MUI and no react-native here.
 */

/** Everything {@link useCepLookup} needs, so the hook signature stays flat. */
interface LookupOptions {
  digits: string;
  complete: boolean;
  disabled: boolean;
  debounceMs: number;
  onLookup?: (cep: string) => Promise<CepAddress | null>;
  onResolved?: (address: CepAddress) => void;
  onNotFound?: () => void;
  /**
   * Ask again for a CEP the person left for another one and came back to inside
   * the wait. Leaving it dropped its answer if that was still on the way, so
   * without this the status stays on `loading`. It also asks again for a CEP that
   * was already answered. Off by default: the web field does not ask again.
   */
  asksAgainOnReturn?: boolean;
}

/**
 * Debounced, race-safe CEP resolution.
 *
 * Two guards earn their keep here: a monotonic sequence id, bumped
 * synchronously on every new query, so a slow response for a since-edited CEP
 * can never land; and a "last queried" marker, so re-rendering (or the caller
 * re-masking the same value) never re-hits the provider.
 */
export function useCepLookup({
  digits,
  complete,
  disabled,
  debounceMs,
  onLookup,
  onResolved,
  onNotFound,
  asksAgainOnReturn = false,
}: LookupOptions): CepLookupStatus {
  const [status, setStatus] = useState<CepLookupStatus>('idle');
  const lastQueriedRef = useRef('');
  const seqRef = useRef(0);
  // Latest callbacks, read at call time — keeps them out of the effect deps so
  // an inline arrow from the caller doesn't re-trigger the lookup every render.
  const lookupRef = useRef(onLookup);
  const resolvedRef = useRef(onResolved);
  const notFoundRef = useRef(onNotFound);
  lookupRef.current = onLookup;
  resolvedRef.current = onResolved;
  notFoundRef.current = onNotFound;

  useEffect(() => {
    if (!complete || disabled || !lookupRef.current) {
      // Editing away from a complete CEP drops any stale status and forgets the
      // last query, so re-typing the same CEP resolves again.
      seqRef.current += 1;
      setStatus('idle');
      lastQueriedRef.current = '';
      return;
    }
    if (lastQueriedRef.current === digits) return;

    if (asksAgainOnReturn) lastQueriedRef.current = '';
    const mySeq = (seqRef.current += 1);
    const handle = setTimeout(() => {
      lastQueriedRef.current = digits;
      setStatus('loading');
      void (async () => {
        // A failing lookup is treated exactly like "not found" — the user types
        // the address instead. Never surfaced as a crash. Going through
        // `Promise.resolve().then` rather than calling directly covers the two
        // failure modes an `await … .catch()` misses: a lookup that throws
        // SYNCHRONOUSLY, and one that returns something other than a promise.
        const address = await Promise.resolve()
          .then(() => lookupRef.current?.(digits))
          .catch(() => null);
        if (seqRef.current !== mySeq) return;
        setStatus(address ? 'found' : 'notfound');
        // A miss is reported too, so a caller that filled from a PREVIOUS CEP
        // can undo it rather than leaving that address under this CEP.
        if (address) resolvedRef.current?.(address);
        else notFoundRef.current?.();
      })();
    }, debounceMs);

    return () => clearTimeout(handle);
  }, [digits, complete, disabled, debounceMs, asksAgainOnReturn]);

  return status;
}
