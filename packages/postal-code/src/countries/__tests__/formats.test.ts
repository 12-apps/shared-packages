import { describe, expect, it } from 'vitest';

import { POSTAL_COUNTRIES } from '../index';
import { POSTAL_FORMATS, postalFormat } from '../formats';

describe('format registry', () => {
  it('holds one format per registry country, the same rules without the providers', () => {
    expect(Object.keys(POSTAL_FORMATS)).toEqual(Object.keys(POSTAL_COUNTRIES));
    for (const [code, country] of Object.entries(POSTAL_COUNTRIES)) {
      const format = postalFormat(code);
      expect(format).not.toHaveProperty('providers');
      expect(format.code).toBe(country.code);
      expect(format.normalize).toBe(country.normalize);
      expect(format.isValid).toBe(country.isValid);
      expect(format.mask).toBe(country.mask);
      expect(format.fields).toEqual(country.fields);
    }
  });

  it('refuses a country it does not hold', () => {
    expect(() => postalFormat('US')).toThrow(/no registry entry for country "US"/);
    expect(() => postalFormat('toString')).toThrow(/no registry entry/);
  });
});
