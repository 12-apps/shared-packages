import { describe, expect, it } from 'vitest';

import { createApiPostalCode } from '../../server';
import { postalCodeManifest } from '../index';
import { postalCodeServerManifest } from '../server';

describe('the server manifest (AC10)', () => {
  it('declares the http capability with createApiPostalCode, under the shared manifest name', () => {
    expect(postalCodeServerManifest.name).toBe(postalCodeManifest.name);
    expect(postalCodeServerManifest.http.create).toBe(createApiPostalCode);
  });

  it('lists http in the shared inventory', () => {
    expect(postalCodeManifest.server).toEqual(['http']);
  });
});
