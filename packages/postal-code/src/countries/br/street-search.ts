/**
 * Brazil's street search: ViaCEP `GET /ws/{UF}/{city}/{street}/json/`, which
 * lists every code of a street in a town (one per stretch, often, for a long
 * avenue), at most 50. BrasilAPI has no such search, so ViaCEP alone.
 *
 * - The street is asked without its kind ({@link streetQuery}); a search is
 *   keyed by what ViaCEP is asked, compared as words, so "R. Sete de
 *   Setembro" and "rua sete de setembro" are one search.
 * - ViaCEP refuses a town or a street under three characters, so such a
 *   search is never asked.
 * - A body that is not a list (ViaCEP's `{ "erro": true }`) is no codes.
 * - Each code once, in ViaCEP's order; a stretch in one pair of outer
 *   parentheses loses them (FUT-7207).
 */

import { cepDigits, isUf } from '@12-apps/forms-core';

import { cleanText } from '../../core/transport';
import type { PostalCodeCandidate, StreetSearch, StreetSearchProvider } from '../../core/types';
import { toUf } from './providers';
import { rankByStreet, streetQuery, townKey } from './street-match';

/** ViaCEP refuses a city or a street of fewer than three characters. */
export const MIN_SEARCH_PART = 3;

/** One row of ViaCEP's street search. */
interface ViaCepRow {
  cep?: unknown;
  logradouro?: unknown;
  complemento?: unknown;
  bairro?: unknown;
  localidade?: unknown;
  uf?: unknown;
}

/** Whether the parentheses of `text` all close, none before it opens. */
function balanced(text: string): boolean {
  let depth = 0;
  for (const char of text) {
    if (char === '(') depth += 1;
    else if (char === ')') {
      if (depth === 0) return false;
      depth -= 1;
    }
  }
  return depth === 0;
}

/**
 * The stretch a code covers, as a picker shows it: trimmed, and without one
 * pair of outer parentheses when they wrap the whole text ("(Jd S Maria)" is
 * "Jd S Maria"); `null` when nothing is left. "(Vila) e (Jd)" keeps its own:
 * its first and last parentheses are two pairs.
 */
export function stretchOf(value: unknown): string | null {
  const text = cleanText(value);
  if (text === null || !text.startsWith('(') || !text.endsWith(')')) return text;
  const inner = text.slice(1, -1);
  return balanced(inner) ? cleanText(inner) : text;
}

function toCandidate(row: ViaCepRow): PostalCodeCandidate | null {
  const digits = cepDigits(typeof row.cep === 'string' ? row.cep : '');
  if (digits.length !== 8) return null;
  return {
    postalCode: digits,
    street: cleanText(row.logradouro),
    stretch: stretchOf(row.complemento),
    neighborhood: cleanText(row.bairro),
    city: cleanText(row.localidade),
    state: toUf(row.uf),
  };
}

/** The street's rows as candidates, each code once. */
function candidatesOf(rows: readonly unknown[]): PostalCodeCandidate[] {
  const seen = new Set<string>();
  const candidates: PostalCodeCandidate[] = [];
  for (const row of rows) {
    if (typeof row !== 'object' || row === null) continue;
    const candidate = toCandidate(row as ViaCepRow);
    if (candidate === null || seen.has(candidate.postalCode)) continue;
    seen.add(candidate.postalCode);
    candidates.push(candidate);
  }
  return candidates;
}

export const viaCepStreetSearchProvider: StreetSearchProvider = {
  name: 'viacep',
  isState: isUf,
  prepare(search: StreetSearch) {
    const street = streetQuery(search.street);
    const city = search.city.trim();
    const state = search.state.trim().toUpperCase();
    if (street.length < MIN_SEARCH_PART || city.length < MIN_SEARCH_PART || !isUf(state)) return null;
    return { street, city, state };
  },
  keyOf(prepared) {
    return `${prepared.state}|${townKey(prepared.city)}|${townKey(prepared.street)}`;
  },
  async search(prepared, http) {
    const url = `https://viacep.com.br/ws/${prepared.state}/${encodeURIComponent(prepared.city)}/${encodeURIComponent(prepared.street)}/json/`;
    const answer = await http(url);
    if (answer.kind === 'failed') return { status: 'failed', reason: answer.reason };
    // ViaCEP answers a street it does not know with 200 `[]`; a 404 on this
    // path is an outage page (a proxy's or a CDN's), so it is a failure: asked
    // once more, never held as "this street has no codes".
    if (answer.kind === 'notFound') return { status: 'failed', reason: 'http' };
    if (!Array.isArray(answer.body)) return { status: 'found', candidates: [] };
    return { status: 'found', candidates: candidatesOf(answer.body) };
  },
  rank(candidates, typedStreet) {
    return rankByStreet(candidates, typedStreet);
  },
};
