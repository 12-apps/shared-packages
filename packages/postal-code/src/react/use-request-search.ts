/**
 * The street search on request (`streetSearch: 'onRequest'`): nothing runs
 * while the form is filled. The person opens a step from the code field,
 * types a street, a town and its state (UF), and asks (Buscar, or Enter). A
 * town goes into the search only with its state: a town with no state is
 * left out, the street is searched alone, and the step asks for the state.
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

/** What a search asks: the trimmed street, and the step's town only with the step's state. */
function queryOf(street: string, town: string, state: string): PostalCodeStreetQuery {
  const city = town.trim();
  const uf = state.trim().toUpperCase();
  return { street: street.trim(), ...(city && uf ? { city, state: uf } : {}) };
}

interface RequestSearch {
  readonly open: boolean;
  readonly street: string;
  readonly town: string;
  /** The step's state (UF), prefilled from the form's. */
  readonly stateCode: string;
  /** The last search had a town and no state, and the step still does: the town was not used. */
  readonly stateNeeded: boolean;
  readonly state: RequestSearchState;
  /** The code the search put in the field: the "filled" line while the field holds it. */
  readonly filled: string | null;
  readonly canSearch: boolean;
  readonly setStreet: (value: string) => void;
  readonly setTown: (value: string) => void;
  readonly setStateCode: (value: string) => void;
  readonly openStep: () => void;
  readonly close: () => void;
  readonly search: () => void;
  readonly pick: (candidate: PostalCodeCandidate) => void;
}

/** The step's UF a taken candidate writes, when the candidate has no state of its own and the form holds another. */
function stepState(candidate: PostalCodeCandidate, current: PostalCodeAddress, stateCode: string): string | null {
  const uf = stateCode.trim().toUpperCase();
  return !candidate.state?.trim() && uf !== '' && uf !== current.state ? uf : null;
}

/** What the person typed in the step: Rua, Cidade, UF, and whether the last search left the town out. */
function useStepInputs(): {
  readonly street: string;
  readonly town: string;
  readonly stateCode: string;
  readonly stateNeeded: boolean;
  readonly setStreet: (value: string) => void;
  readonly setTown: (value: string) => void;
  readonly setStateCode: (value: string) => void;
  /** Rua, Cidade and UF from the form, as the step opens. */
  readonly prefill: (address: PostalCodeAddress) => void;
  /** A search is asked with this town: notes whether its query left it out. */
  readonly asked: (town: string, query: PostalCodeStreetQuery) => void;
} {
  const [street, setStreet] = useState('');
  const [town, setTown] = useState('');
  const [stateCode, setStateCode] = useState('');
  // Set by a search that left its town out for want of a state.
  const [townLeftOut, setTownLeftOut] = useState(false);
  const prefill = useCallback((address: PostalCodeAddress) => {
    setStreet(address.street);
    setTown(address.city);
    setStateCode(address.state);
    setTownLeftOut(false);
  }, []);
  const asked = useCallback((typedTown: string, query: PostalCodeStreetQuery) => {
    setTownLeftOut(typedTown.trim() !== '' && query.city === undefined);
  }, []);
  const stateNeeded = townLeftOut && town.trim() !== '' && stateCode.trim() === '';
  return { street, town, stateCode, stateNeeded, setStreet, setTown, setStateCode, prefill, asked };
}

/** The patch a taken candidate writes: its fields, the street and, with no town or state of its own, the step's Cidade and UF. */
function takenPatch(
  candidate: PostalCodeCandidate,
  current: PostalCodeAddress,
  typed: { readonly street: string; readonly town: string; readonly stateCode: string },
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
  const uf = stepState(candidate, current, typed.stateCode);
  if (uf !== null) patch.state = uf;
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
  const inputs = useStepInputs();
  const { street, town, stateCode, prefill, asked: noteAsked } = inputs;
  const [state, setState] = useState<RequestSearchState>(IDLE);
  const [filled, setFilled] = useState<string | null>(null);
  // Bumped by every search and every close: an answer for an older one is dropped.
  const turn = useTurn();
  const latest = useRef({ address, change, onTaken, street, town, stateCode });
  latest.current = { address, change, onTaken, street, town, stateCode };
  const take = useCallback(
    (candidate: PostalCodeCandidate) => {
      const { address: current, change: apply, onTaken: done, street: typed, town: typedTown, stateCode: typedState } = latest.current;
      const patch = takenPatch(candidate, current, { street: typed, town: typedTown, stateCode: typedState }, country);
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
    prefill(latest.current.address);
    setState(IDLE);
    setOpen(true);
  }, [prefill]);

  const canSearch = searchByStreet !== undefined && street.trim().length >= MIN_STREET_CHARS && state.kind !== 'searching';

  const search = useCallback(() => {
    const { street: typed, town: typedTown, stateCode: typedState, address: current } = latest.current;
    if (!searchByStreet || typed.trim().length < MIN_STREET_CHARS) return;
    turn.current += 1;
    const mine = turn.current;
    const asked = current.postalCode;
    const query = queryOf(typed, typedTown, typedState);
    noteAsked(typedTown, query);
    setState({ kind: 'searching' });
    void Promise.resolve()
      .then(() => searchByStreet(query))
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
  }, [searchByStreet, config.report, take, noteAsked]);

  const { stateNeeded, setStreet, setTown, setStateCode } = inputs;
  return { open, street, town, stateCode, stateNeeded, state, filled, canSearch, setStreet, setTown, setStateCode, openStep, close, search, pick: take };
}
