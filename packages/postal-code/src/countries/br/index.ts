/**
 * Brazil's registry entry: an eight-digit code masked `#####-###`, the four
 * address fields a lookup fills, BrasilAPI then ViaCEP, and ViaCEP's street
 * search.
 */

import { cepDigits, formatCep, isValidCep } from '@12-apps/forms-core';

import type { PostalCountry } from '../../core/types';
import { brasilApiProvider, viaCepProvider } from './providers';
import { viaCepStreetSearchProvider } from './street-search';

export const brazil: PostalCountry = {
  code: 'BR',
  normalize: cepDigits,
  isValid: isValidCep,
  mask: formatCep,
  fields: ['street', 'neighborhood', 'city', 'state'],
  providers: [brasilApiProvider, viaCepProvider],
  streetSearch: viaCepStreetSearchProvider,
};

export { brasilApiProvider, viaCepProvider, viaCepStreetSearchProvider };
export { MIN_SEARCH_PART, stretchOf } from './street-search';
export { rankByStreet, sameStreet, streetQuery, townKey } from './street-match';
