/**
 * Brazil's registry entry: an eight-digit code masked `#####-###`, the four
 * address fields a lookup fills, and BrasilAPI then ViaCEP.
 */

import { cepDigits, formatCep, isValidCep } from '@12-apps/forms-core';

import type { PostalCountry } from '../../core/types';
import { brasilApiProvider, viaCepProvider } from './providers';

export const brazil: PostalCountry = {
  code: 'BR',
  normalize: cepDigits,
  isValid: isValidCep,
  mask: formatCep,
  fields: ['street', 'neighborhood', 'city', 'state'],
  providers: [brasilApiProvider, viaCepProvider],
};

export { brasilApiProvider, viaCepProvider };
