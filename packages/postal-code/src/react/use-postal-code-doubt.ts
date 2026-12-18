/**
 * The CEP doubt's check: the postal code against the typed street. A complete
 * code is asked of the host's lookup, and when the street or the town it
 * names is not the one typed, the code is in doubt. Nothing is changed for the
 * person: a door in another town keeps its town until they answer.
 *
 * The check lives in the HOST's flow, not in the warning (`PostalCodeCheck`),
 * which unmounts when the person moves on: a check that unmounted with it
 * would be skipped by anyone faster than the settle time. The host holds its
 * quote and its save while `pending`.
 *
 * - `live` — the lookup runs once the address settles, and the warning shows
 *   while the form is filled.
 * - `onSave` — nothing runs while the form is filled. `confirmSave()` asks at
 *   the host's save: the first save of a code of another street is held (the
 *   answer is `'hold'`, and the warning shows under the code); the second goes
 *   through. Changing the code, the street or the town, or emptying the code,
 *   asks again. A code whose own lookup found nothing or failed is never held.
 *   Nothing is stored and nothing is reported.
 *
 * Staff only: nothing here is on the storefront entry's graph.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { postalCodeFitsPlace } from '../countries/br/street-match';
import type { DoubtCheckMode, ResolvedPostalCodeConfig } from './config';
import { SETTLE_MS } from './use-street-search';
import type { PostalCodeAddress } from './types';

/** What the warning names: the code as typed, and the street and town it belongs to. */
export interface PostalCodeNamed {
  readonly postalCode: string;
  readonly street: string | null;
  readonly town: string | null;
}

/** The check's state, as the host holds it. */
export interface PostalCodeDoubt {
  readonly mode: DoubtCheckMode;
  /** What the doubted code is, while it is shown (`live`) or held (`onSave`); `null` while nothing is in doubt. */
  readonly named: PostalCodeNamed | null;
  /** `live`: the address as it stands has not been answered yet (settling, or asked and not back). Always `false` in `onSave`. */
  readonly pending: boolean;
  /**
   * Call it at the host's save. `'hold'`: do not save, the warning is shown,
   * save again to go through. `'go'`: save. Always `'go'` in `live`.
   */
  readonly confirmSave: () => Promise<'go' | 'hold'>;
}

const fail = (what: string): never => {
  throw new Error(`@12-apps/postal-code: ${what}`);
};

/** The address as the check reads it: the code, street, town and state; `null` while the code is not whole. */
function doorOf(config: ResolvedPostalCodeConfig, address: PostalCodeAddress): string | null {
  if (!config.format.isValid(address.postalCode)) return null;
  return [config.format.normalize(address.postalCode), address.street, address.city, address.state].join('|');
}

/** Asks the lookup about the code; what it names when that is not the typed place, else `null`. A lookup that throws asks nothing. */
async function askNamed(config: ResolvedPostalCodeConfig, address: PostalCodeAddress): Promise<PostalCodeNamed | null> {
  const answer = await Promise.resolve()
    .then(() => config.lookup(config.format.normalize(address.postalCode)))
    .catch(() => null);
  if (answer === null || answer.status !== 'found' || postalCodeFitsPlace(answer.address, address)) return null;
  const { street, city, state } = answer.address;
  const town = [city, state].filter(Boolean).join('/');
  return { postalCode: address.postalCode, street, town: town === '' ? null : town };
}

export function usePostalCodeDoubt(
  config: ResolvedPostalCodeConfig,
  input: {
    readonly address: PostalCodeAddress;
    /** A street or a neighbourhood was typed on this door: its code is checked from now on. */
    readonly armed: boolean;
  },
): PostalCodeDoubt {
  if (config.checkWords === undefined) fail('config.checkWords is required for the doubt');
  const { address, armed } = input;
  const mode = config.doubtCheck;
  const addressRef = useRef(address);
  addressRef.current = address;
  const door = armed ? doorOf(config, address) : null;
  const [named, setNamed] = useState<PostalCodeNamed | null>(null);
  // The door the last answer was for: pending until it is this one.
  const [answered, setAnswered] = useState<string | null>(null);
  const [held, setHeld] = useState<{ readonly door: string; readonly named: PostalCodeNamed } | null>(null);
  const heldRef = useRef(held);
  heldRef.current = held;

  useEffect(() => {
    if (mode !== 'live') return undefined;
    if (door === null) {
      setNamed(null);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void askNamed(config, addressRef.current).then((next) => {
        if (cancelled) return;
        setAnswered(door);
        setNamed(next);
      });
    }, SETTLE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode, door, config]);

  // Changing the code, the street or the town, or emptying the code, asks again.
  useEffect(() => {
    if (held !== null && held.door !== door) setHeld(null);
  }, [door, held]);

  const confirmSave = useCallback(async (): Promise<'go' | 'hold'> => {
    if (mode !== 'onSave') return 'go';
    const asked = armed ? doorOf(config, addressRef.current) : null;
    if (asked === null || heldRef.current?.door === asked) return 'go';
    const next = await askNamed(config, addressRef.current);
    // The door moved on while the lookup was out: ask for the one that stands.
    if ((armed ? doorOf(config, addressRef.current) : null) !== asked) return confirmSave();
    if (next === null) return 'go';
    setHeld({ door: asked, named: next });
    return 'hold';
  }, [mode, armed, config]);

  const shown = mode === 'live' ? (named?.postalCode === address.postalCode ? named : null) : (held?.door === door ? held.named : null);
  return { mode, named: shown, pending: mode === 'live' && door !== null && answered !== door, confirmSave };
}
