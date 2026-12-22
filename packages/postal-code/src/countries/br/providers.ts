/**
 * Brazil's two keyless providers, in fallback order: BrasilAPI (which itself
 * aggregates several sources), then ViaCEP direct. Both are free public
 * services with no availability guarantee, which is why a failure is told
 * apart from "this code does not exist".
 *
 * Outcome rules, per provider: a 404, ViaCEP's 200 `{ erro: true }` body, or a
 * body with no `cep` is `notFound`; everything the transport calls a failure
 * stays `failed` with its reason.
 *
 * A hit with no street at all is a range placeholder (common for the single
 * code of a small municipality): it is still `found`, because it fills the
 * city and the state.
 *
 * `street` is the name alone: a provider that writes the code's number range
 * after it has the range cut ({@link withoutRange}).
 */

import { isUf } from '@12-apps/forms-core';

import { cleanText } from '../../core/transport';
import type { GetJson, PostalCodeProvider, ProviderOutcome } from '../../core/types';
import { withoutRange } from './street-range';

/** BrasilAPI `GET /api/cep/v2/{code}`. */
interface BrasilApiBody {
  cep?: unknown;
  state?: unknown;
  city?: unknown;
  neighborhood?: unknown;
  street?: unknown;
}

/** ViaCEP `GET /ws/{code}/json/`. Signals "not found" with `{ erro: … }`, HTTP 200. */
interface ViaCepBody {
  cep?: unknown;
  logradouro?: unknown;
  bairro?: unknown;
  localidade?: unknown;
  uf?: unknown;
  erro?: unknown;
}

/** A provider's state: uppercase, and only when it is one of the 27 federative units. */
export function toUf(value: unknown): string | null {
  const text = cleanText(value)?.toUpperCase();
  return text !== undefined && isUf(text) ? text : null;
}

function asRecord(body: unknown): Record<string, unknown> {
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
}

/** Every provider's first step: a transport answer that is not a body is already the outcome. */
async function readBody(http: GetJson, url: string): Promise<{ body: Record<string, unknown> } | ProviderOutcome> {
  const answer = await http(url);
  if (answer.kind === 'notFound') return { status: 'notFound' };
  if (answer.kind === 'failed') return { status: 'failed', reason: answer.reason };
  return { body: asRecord(answer.body) };
}

export const brasilApiProvider: PostalCodeProvider = {
  name: 'brasilapi',
  async lookup(postalCode, http) {
    const read = await readBody(http, `https://brasilapi.com.br/api/cep/v2/${postalCode}`);
    if ('status' in read) return read;
    const body: BrasilApiBody = read.body;
    if (cleanText(body.cep) === null) return { status: 'notFound' };
    return {
      status: 'found',
      address: {
        postalCode,
        street: withoutRange(cleanText(body.street)),
        neighborhood: cleanText(body.neighborhood),
        city: cleanText(body.city),
        state: toUf(body.state),
      },
    };
  },
};

export const viaCepProvider: PostalCodeProvider = {
  name: 'viacep',
  async lookup(postalCode, http) {
    const read = await readBody(http, `https://viacep.com.br/ws/${postalCode}/json/`);
    if ('status' in read) return read;
    const body: ViaCepBody = read.body;
    // ViaCEP answers 200 with `{ "erro": "true" }` (or `true`) for an unknown code.
    if (Boolean(body.erro) || cleanText(body.cep) === null) return { status: 'notFound' };
    return {
      status: 'found',
      address: {
        postalCode,
        street: withoutRange(cleanText(body.logradouro)),
        neighborhood: cleanText(body.bairro),
        city: cleanText(body.localidade),
        state: toUf(body.uf),
      },
    };
  },
};
