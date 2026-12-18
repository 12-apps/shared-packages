/**
 * Brazil's registry entry: its format (`./format`), then BrasilAPI and
 * ViaCEP, and ViaCEP's street search.
 */

import type { PostalCountry } from '../../core/types';
import { brazilFormat } from './format';
import { brasilApiProvider, viaCepProvider } from './providers';
import { viaCepStreetSearchProvider } from './street-search';

export const brazil: PostalCountry = {
  ...brazilFormat,
  providers: [brasilApiProvider, viaCepProvider],
  streetSearch: viaCepStreetSearchProvider,
};

export { brasilApiProvider, viaCepProvider, viaCepStreetSearchProvider };
export { MIN_SEARCH_PART, stretchOf } from './street-search';
export { rankByStreet, sameStreet, sameStreetExactly, streetQuery, townKey } from './street-match';
