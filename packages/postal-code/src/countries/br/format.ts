/**
 * Brazil's format: an eight-digit code masked `#####-###`, and the four
 * address fields a lookup fills. Its own module so the web field reads the
 * format without the providers.
 */

import { cepDigits, formatCep, isValidCep } from '@12-apps/forms-core';

import type { PostalFormat } from '../../core/types';

export const brazilFormat: PostalFormat = {
  code: 'BR',
  normalize: cepDigits,
  isValid: isValidCep,
  mask: formatCep,
  fields: ['street', 'neighborhood', 'city', 'state'],
};
