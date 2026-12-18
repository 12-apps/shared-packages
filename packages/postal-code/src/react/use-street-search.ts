/**
 * The postal code looked up from the address, with no button (`streetSearch:
 * 'auto'`): while a required code is empty and the form holds a street and a
 * town (or a neighbourhood), the street's codes are asked once the address
 * sits still.
 *
 * - One code of the typed street: taken, and the form says it was filled.
 * - Several: listed for one tap; nothing is filled until someone picks.
 * - None: nothing changes, the help line stays.
 * - The host's budget refused (`limited`): the limited line, nothing reported.
 * - A failure (a rejection, a malformed answer, a `failed` answer): the
 *   failure line, reported once through the host's `report`.
 *
 * It asks only while the code is empty, so it never overwrites a code someone
 * typed or picked. Staff only.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import type { PostalCodeCandidate } from '../core/types';
import type { PostalCodeReport, PostalCodeReportContext, PostalCodeStreetQuery, ResolvedPostalCodeConfig } from './config';
import { candidatePatch, foundOf } from './street-candidates';
import type { PostalCodeAddress, PostalCodeAddressPatch } from './types';

/** The route refuses a street under three characters: never asked. */
const MIN_STREET = 3;

/** How long the address must sit still before its code is asked about. */
export const SETTLE_MS = 600;

/** What the search shows under the code. */
export type StreetSearchState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'searching' }
  | { readonly kind: 'many'; readonly candidates: readonly PostalCodeCandidate[] }
  | { readonly kind: 'filled' }
  | { readonly kind: 'none' }
  | { readonly kind: 'limited' }
  | { readonly kind: 'failed' };

/** The address the search would ask about, or `null` when it may not ask. */
export function addressQuestion(address: PostalCodeAddress, active: boolean): string | null {
  if (!active || address.postalCode.trim() !== '') return null;
  const street = address.street.trim();
  if (street.length < MIN_STREET) return null;
  if (address.city.trim() === '' && address.neighborhood.trim() === '') return null;
  return [street, address.city.trim(), address.state.trim().toUpperCase(), address.neighborhood.trim()].join('|');
}

/** The search's question: the trimmed street, and the town only with its state. */
export function streetQueryOf(address: PostalCodeAddress): PostalCodeStreetQuery {
  const city = address.city.trim();
  const state = address.state.trim().toUpperCase();
  return { street: address.street.trim(), ...(city && state ? { city, state } : {}) };
}

/** What a settled search left for one question. */
type Answered =
  | { readonly question: string; readonly kind: 'many'; readonly candidates: readonly PostalCodeCandidate[] }
  | { readonly question: string; readonly kind: 'none' | 'limited' | 'failed' };

/** An HTTP status a host's error carries (`error.status`), when it is one. */
export function statusOf(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const { status } = error as { status?: unknown };
  return typeof status === 'number' && Number.isInteger(status) ? status : undefined;
}

/**
 * Reports a failure with a package-made error: the host's own error may carry
 * the request (the address), so only its status goes on.
 */
export function reportFailure(report: PostalCodeReport | undefined, context: Omit<PostalCodeReportContext, 'level' | 'operation'>): void {
  const full: PostalCodeReportContext = { level: 'error', operation: 'searchByStreet', ...context };
  const status = full.status === undefined ? '' : ` (status ${String(full.status)})`;
  try {
    report?.(new Error(`@12-apps/postal-code: the street search failed: ${full.reason}${status}`), full);
  } catch {
    // A host port that throws must not break the form.
  }
}

/** What shows now: a wait or an answer only for the address as it stands, the fill only while its code is there. */
function stateNow(
  question: string | null,
  asking: string | null,
  answered: Answered | null,
  filled: string | null,
  postalCode: string,
): StreetSearchState {
  if (filled !== null && postalCode === filled) return { kind: 'filled' };
  if (question === null) return { kind: 'idle' };
  if (asking === question) return { kind: 'searching' };
  if (answered?.question !== question) return { kind: 'idle' };
  return answered.kind === 'many' ? { kind: 'many', candidates: answered.candidates } : { kind: answered.kind };
}

export function useStreetSearch(input: {
  readonly address: PostalCodeAddress;
  /** The code is required and "no postal code" is not ticked. */
  readonly active: boolean;
  readonly config: ResolvedPostalCodeConfig;
  readonly change: (patch: PostalCodeAddressPatch) => void;
}): { readonly state: StreetSearchState; readonly pick: (candidate: PostalCodeCandidate) => void } {
  const { address, active, config, change } = input;
  const { searchByStreet, country } = config;
  const auto = config.streetSearch === 'auto';
  const [answered, setAnswered] = useState<Answered | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  // The code the search put in the field: the "filled" line while the field still holds it.
  const [filled, setFilled] = useState<string | null>(null);
  const addressRef = useRef(address);
  addressRef.current = address;
  const changeRef = useRef(change);
  changeRef.current = change;
  const reportRef = useRef(config.report);
  reportRef.current = config.report;
  const question = searchByStreet && auto ? addressQuestion(address, active) : null;

  useEffect(() => {
    if (question === null || !searchByStreet) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      setAsking(question);
      void Promise.resolve()
        .then(() => searchByStreet(streetQueryOf(addressRef.current)))
        .then(
          (answer) => ({ answer, threw: false as const, error: undefined }),
          (error: unknown) => ({ answer: undefined, threw: true as const, error }),
        )
        .then(({ answer, threw, error }) => {
          if (cancelled) return;
          setAsking(null);
          if (threw) {
            const status = statusOf(error);
            reportFailure(reportRef.current, { reason: 'threw', ...(status === undefined ? {} : { status }) });
            setAnswered({ question, kind: 'failed' });
            return;
          }
          const current = addressRef.current;
          const next = foundOf(answer, current.street, current.neighborhood);
          if (!('take' in next) && next.kind === 'failed') {
            reportFailure(reportRef.current, { reason: next.reason });
            setAnswered({ question, kind: 'failed' });
            return;
          }
          // Typed or picked meanwhile: the person's code wins.
          if (current.postalCode.trim() !== '') return;
          if ('take' in next) {
            const patch = candidatePatch(next.take, current, country);
            setFilled(patch.postalCode ?? null);
            changeRef.current(patch);
            return;
          }
          setAnswered(next.kind === 'many' ? { question, kind: 'many', candidates: next.candidates } : { question, kind: next.kind });
        });
    }, SETTLE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [question, searchByStreet, country]);

  const pick = useCallback(
    (candidate: PostalCodeCandidate) => {
      const patch = candidatePatch(candidate, addressRef.current, country);
      setAnswered(null);
      setFilled(patch.postalCode ?? null);
      changeRef.current(patch);
    },
    [country],
  );

  return { state: stateNow(question, asking, answered, filled, address.postalCode), pick };
}
