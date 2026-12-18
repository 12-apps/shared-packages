/**
 * The street search on request (`streetSearch: 'onRequest'`): nothing runs
 * while the form is filled. The person opens a step from the code field,
 * types a street and a town, and asks (Buscar, or Enter).
 *
 * - One code: taken, the step closes, the form says it was filled.
 * - Several: listed for one tap; nothing is filled until someone picks.
 * - None, `limited`, a failure: the step stays open and says so; only a
 *   failure is reported, once, through the host's `report`.
 *
 * Staff only: nothing here is on the storefront entry's graph.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import type { PostalCodeCandidate } from '../core/types';
import type { PostalCodeStreetQuery, ResolvedPostalCodeConfig } from './config';
import { candidatePatch, readStreetSearch } from './street-candidates';
import { reportFailure, statusOf } from './use-street-search';
import type { PostalCodeAddress, PostalCodeAddressPatch } from './types';

/** The route refuses a street under three characters: never asked. */
const MIN_STREET_CHARS = 3;

/** What the step shows under its inputs. */
export type RequestSearchState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'searching' }
  | { readonly kind: 'many'; readonly candidates: readonly PostalCodeCandidate[] }
  | { readonly kind: 'none' | 'limited' | 'failed' };

const IDLE: RequestSearchState = { kind: 'idle' };

/** What a search asks: the trimmed street, and the town only with the form's state. */
function queryOf(street: string, town: string, state: string): PostalCodeStreetQuery {
  const city = town.trim();
  const uf = state.trim().toUpperCase();
  return { street: street.trim(), ...(city && uf ? { city, state: uf } : {}) };
}

interface RequestSearch {
  readonly open: boolean;
  readonly street: string;
  readonly town: string;
  readonly state: RequestSearchState;
  /** The code the search put in the field: the "filled" line while the field holds it. */
  readonly filled: string | null;
  readonly canSearch: boolean;
  readonly setStreet: (value: string) => void;
  readonly setTown: (value: string) => void;
  readonly openStep: () => void;
  readonly close: () => void;
  readonly search: () => void;
  readonly pick: (candidate: PostalCodeCandidate) => void;
}

/** The patch a taken candidate writes: its fields, the street and, with no town of its own, the step's Cidade. */
function takenPatch(
  candidate: PostalCodeCandidate,
  current: PostalCodeAddress,
  typed: { readonly street: string; readonly town: string },
  country: ResolvedPostalCodeConfig['country'],
): { -readonly [K in keyof PostalCodeAddressPatch]: PostalCodeAddressPatch[K] } {
  const patch: { -readonly [K in keyof PostalCodeAddressPatch]: PostalCodeAddressPatch[K] } = candidatePatch(
    candidate,
    current,
    country,
  );
  const street = candidate.street?.trim() || typed.street.trim();
  if (street !== '' && street !== current.street) patch.street = street;
  const town = typed.town.trim();
  if (!candidate.city?.trim() && town !== '' && town !== current.city) patch.city = town;
  return patch;
}

type Outcome = { readonly threw: true; readonly error: unknown } | { readonly threw: false; readonly answer: unknown };

/** What an answer means: a state to show, or the one candidate to take. Failures are reported here, once. */
function reaction(outcome: Outcome, report: ResolvedPostalCodeConfig['report']): RequestSearchState | PostalCodeCandidate {
  if (outcome.threw) {
    const status = statusOf(outcome.error);
    reportFailure(report, { reason: 'threw', ...(status === undefined ? {} : { status }) });
    return { kind: 'failed' };
  }
  const found = readStreetSearch(outcome.answer);
  if (found.kind === 'failed') {
    reportFailure(report, { reason: found.reason });
    return { kind: 'failed' };
  }
  if (found.kind !== 'many') return { kind: found.kind };
  const [only] = found.candidates;
  return found.candidates.length === 1 && only ? only : { kind: 'many', candidates: found.candidates };
}

const isCandidate = (value: RequestSearchState | PostalCodeCandidate): value is PostalCodeCandidate => !('kind' in value);

/** The counter an answer is checked against; it moves on unmount too, so an answer after the field is gone reaches nobody. */
function useTurn(): { current: number } {
  const turn = useRef(0);
  useEffect(
    () => () => {
      turn.current += 1;
    },
    [],
  );
  return turn;
}

export function useRequestSearch(input: {
  readonly address: PostalCodeAddress;
  readonly config: ResolvedPostalCodeConfig;
  readonly change: (patch: PostalCodeAddressPatch) => void;
  /** Called after a code was taken or picked, the step already closed. */
  readonly onTaken: () => void;
}): RequestSearch {
  const { address, config, change, onTaken } = input;
  const { searchByStreet, country } = config;
  const [open, setOpen] = useState(false);
  const [street, setStreet] = useState('');
  const [town, setTown] = useState('');
  const [state, setState] = useState<RequestSearchState>(IDLE);
  const [filled, setFilled] = useState<string | null>(null);
  // Bumped by every search and every close: an answer for an older one is dropped.
  const turn = useTurn();
  const latest = useRef({ address, change, onTaken, street, town });
  latest.current = { address, change, onTaken, street, town };
  const take = useCallback(
    (candidate: PostalCodeCandidate) => {
      const { address: current, change: apply, onTaken: done, street: typed, town: typedTown } = latest.current;
      const patch = takenPatch(candidate, current, { street: typed, town: typedTown }, country);
      turn.current += 1;
      setOpen(false);
      setState(IDLE);
      setFilled(patch.postalCode ?? null);
      apply(patch);
      done();
    },
    [country],
  );

  const close = useCallback(() => {
    turn.current += 1;
    setOpen(false);
    setState(IDLE);
  }, []);

  const openStep = useCallback(() => {
    turn.current += 1;
    setStreet(latest.current.address.street);
    setTown(latest.current.address.city);
    setState(IDLE);
    setOpen(true);
  }, []);

  const canSearch = searchByStreet !== undefined && street.trim().length >= MIN_STREET_CHARS && state.kind !== 'searching';

  const search = useCallback(() => {
    const { street: typed, town: typedTown, address: current } = latest.current;
    if (!searchByStreet || typed.trim().length < MIN_STREET_CHARS) return;
    turn.current += 1;
    const mine = turn.current;
    const asked = current.postalCode;
    setState({ kind: 'searching' });
    void Promise.resolve()
      .then(() => searchByStreet(queryOf(typed, typedTown, current.state)))
      .then(
        (answer): Outcome => ({ threw: false, answer }),
        (error: unknown): Outcome => ({ threw: true, error }),
      )
      .then((outcome) => {
        if (mine !== turn.current) return;
        if (latest.current.address.postalCode !== asked) {
          // A code typed meanwhile wins: the late answer is dropped, the step is free again.
          setState(IDLE);
          return;
        }
        const next = reaction(outcome, config.report);
        if (isCandidate(next)) take(next);
        else setState(next);
      });
  }, [searchByStreet, config.report, take]);

  return { open, street, town, state, filled, canSearch, setStreet, setTown, openStep, close, search, pick: take };
}
