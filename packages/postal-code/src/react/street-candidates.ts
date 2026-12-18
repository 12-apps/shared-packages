/**
 * The street search's pieces for a form, pure and renderer-free: what an
 * answer means to the form, which lone code to take without asking, how a
 * candidate reads on one line, and what a pick writes. Staff only: nothing
 * here is on the storefront entry's graph.
 */

import type { FailureReason, PostalCodeCandidate, StreetSearchResult } from '../core/types';
import { stretchOf } from '../countries/br/street-search';
import { sameStreet, sameStreetExactly, townKey } from '../countries/br/street-match';
import { postalFormat, type PostalFormatCode } from '../countries/formats';
import type { PostalCodeAddress, PostalCodeAddressPatch } from './types';

/** What a street search answered, as the form reads it. */
export type StreetSearchFound =
  | { readonly kind: 'many'; readonly candidates: readonly PostalCodeCandidate[] }
  | { readonly kind: 'none' }
  | { readonly kind: 'limited' }
  | { readonly kind: 'failed'; readonly reason: Exclude<FailureReason, 'limited'> | 'malformed' };

/** Any answer that is not a well-formed one. */
const MALFORMED: StreetSearchFound = { kind: 'failed', reason: 'malformed' };

/** A candidate is well formed: a code, and every other key a string or `null`. */
function isCandidate(value: unknown): value is PostalCodeCandidate {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  if (typeof row.postalCode !== 'string' || row.postalCode === '') return false;
  return (['street', 'stretch', 'neighborhood', 'city', 'state'] as const).every(
    (key) => row[key] === null || row[key] === undefined || typeof row[key] === 'string',
  );
}

/**
 * Reads a street search's answer. Anything but a well-formed answer is a
 * failure; a `limited` refusal is its own outcome (a budget, not a fault); an
 * empty list is `none`.
 */
export function readStreetSearch(answer: unknown): StreetSearchFound {
  if (typeof answer !== 'object' || answer === null) return MALFORMED;
  const { status } = answer as { status?: unknown };
  if (status === 'failed') return readFailed(answer as { reason?: unknown });
  if (status !== 'found') return MALFORMED;
  return readCandidates(answer as { candidates?: unknown });
}

/** A `failed` answer: `limited` is its own outcome, an unknown reason is malformed. */
function readFailed({ reason }: { reason?: unknown }): StreetSearchFound {
  if (reason === 'limited') return { kind: 'limited' };
  const known = reason === 'timeout' || reason === 'http' || reason === 'network';
  return known ? { kind: 'failed', reason } : MALFORMED;
}

/** A `found` answer's list: every row well formed, an empty one `none`. */
function readCandidates({ candidates }: { candidates?: unknown }): StreetSearchFound {
  if (!Array.isArray(candidates) || !candidates.every(isCandidate)) return MALFORMED;
  return candidates.length === 0 ? { kind: 'none' } : { kind: 'many', candidates };
}

/**
 * The lone code is the typed door's: its street exactly (or none, a town's
 * single code), and its neighbourhood where both name one. A same-named street
 * of another kind, a street the typed one is only the tail of, or one in
 * another neighbourhood is listed for the person to pick, never taken.
 */
function takesItself(candidate: PostalCodeCandidate, typedStreet: string, typedNeighborhood: string): boolean {
  if (candidate.street !== null && !sameStreetExactly(candidate.street, typedStreet)) return false;
  const theirs = candidate.neighborhood?.trim() ?? '';
  return theirs === '' || typedNeighborhood.trim() === '' || townKey(theirs) === townKey(typedNeighborhood);
}

/** What the form does with an answer: take one code at once, or show what was found. */
export function foundOf(
  answer: StreetSearchResult | unknown,
  typedStreet: string,
  typedNeighborhood: string,
): StreetSearchFound | { readonly take: PostalCodeCandidate } {
  const found = readStreetSearch(answer);
  if (found.kind !== 'many') return found;
  const [only] = found.candidates;
  if (found.candidates.length === 1 && only && takesItself(only, typedStreet, typedNeighborhood)) return { take: only };
  return found;
}

/** The stretch as one line draws it: one pair of parentheses at most, nothing for an empty one. */
function stretchText(stretch: string | null): string | null {
  const text = stretchOf(stretch);
  return text === null || text === '' ? null : text;
}

/**
 * A candidate as one line: code · street (stretch) · neighbourhood · town/state.
 * A stretch the provider already wrapped in parentheses draws with one pair; an
 * empty "()" draws no stretch.
 */
export function candidateLine(candidate: PostalCodeCandidate, country: PostalFormatCode): string {
  const stretch = stretchText(candidate.stretch);
  const street = stretch === null ? candidate.street : `${candidate.street ?? ''} (${stretch})`.trim();
  const town = [candidate.city, candidate.state].filter(Boolean).join('/');
  return [postalFormat(country).mask(candidate.postalCode), street, candidate.neighborhood, town]
    .filter((part) => part)
    .join(' · ');
}

/** The candidate's trimmed value when it names one that `differs` from the typed one, else `null`. */
function differing(value: string | null | undefined, differs: (theirs: string) => boolean): string | null {
  const theirs = value?.trim() ?? '';
  return theirs !== '' && differs(theirs) ? theirs : null;
}

/**
 * What a picked (or taken) candidate writes: the code, and the town, state and
 * neighbourhood where they differ from the typed ones (by `townKey`). A
 * candidate with no neighbourhood leaves the typed one.
 */
export function candidatePatch(
  candidate: PostalCodeCandidate,
  address: Pick<PostalCodeAddress, 'neighborhood' | 'city' | 'state'>,
  country: PostalFormatCode,
): PostalCodeAddressPatch {
  const patch: { -readonly [K in keyof PostalCodeAddressPatch]: PostalCodeAddressPatch[K] } = {
    postalCode: postalFormat(country).mask(candidate.postalCode),
  };
  const city = differing(candidate.city, (theirs) => townKey(theirs) !== townKey(address.city));
  if (city !== null) patch.city = city;
  const state = differing(candidate.state, (theirs) => theirs !== address.state.trim().toUpperCase());
  if (state !== null) patch.state = state;
  const neighborhood = differing(candidate.neighborhood, (theirs) => townKey(theirs) !== townKey(address.neighborhood));
  if (neighborhood !== null) patch.neighborhood = neighborhood;
  return patch;
}

/**
 * The candidates with the typed street's own first, and the same-named streets
 * of another kind (the Parque, the Travessa) apart. A candidate that names no
 * street is the typed street's own.
 */
export function splitByStreet(
  candidates: readonly PostalCodeCandidate[],
  typed: string,
): { readonly own: readonly PostalCodeCandidate[]; readonly other: readonly PostalCodeCandidate[] } {
  const own = candidates.filter((candidate) => candidate.street === null || sameStreet(candidate.street, typed));
  return { own, other: candidates.filter((candidate) => !own.includes(candidate)) };
}
