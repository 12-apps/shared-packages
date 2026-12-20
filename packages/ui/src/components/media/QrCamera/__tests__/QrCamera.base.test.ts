/**
 * The format list both renderers take (FUT-7625): every name a host may ask
 * `QrCamera` for, spelled as the Barcode Detection API spells it.
 */
import { describe, expect, it } from 'vitest';

import { needsOneDimensional, PRODUCT_CODE_FORMATS, QR_ONLY, SCAN_FORMATS } from '../QrCamera.base';

describe('SCAN_FORMATS', () => {
  it('lists the QR, the retail codes and Code 128', () => {
    expect(SCAN_FORMATS).toEqual(['qr_code', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128']);
  });

  it('covers every preset', () => {
    for (const format of [...QR_ONLY, ...PRODUCT_CODE_FORMATS]) {
      expect(SCAN_FORMATS).toContain(format);
    }
  });

  it('keeps the presets as they were: Code 128 is asked for by name', () => {
    expect(PRODUCT_CODE_FORMATS).not.toContain('code_128');
  });
});

describe('needsOneDimensional', () => {
  it('reads a Code 128 ask as 1D, alone or beside the QR', () => {
    expect(needsOneDimensional(['code_128'])).toBe(true);
    expect(needsOneDimensional(['qr_code', 'code_128'])).toBe(true);
  });
});
