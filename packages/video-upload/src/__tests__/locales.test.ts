import { assertLocaleParity } from '@12-apps/i18n/testing';
import { describe, expect, it } from 'vitest';

import { VIDEO_UPLOAD_MESSAGES } from '../locales';

const CONTEXT = { maxBytes: 9 * 1024 * 1024, maxSeconds: 41, maxPerScope: 7 };

// The packs hold factories, so what they RETURN is compared.
const SPOKEN = {
  'pt-BR': VIDEO_UPLOAD_MESSAGES['pt-BR'](CONTEXT),
  'en-US': VIDEO_UPLOAD_MESSAGES['en-US'](CONTEXT),
};

describe('the locale packs', () => {
  it('speak both languages the same way', () => {
    assertLocaleParity('VIDEO_UPLOAD_MESSAGES', SPOKEN);
  });

  it('write the size the way each language does, one unit each', () => {
    for (const messages of Object.values(SPOKEN)) {
      expect(messages.too_large.match(/MB/g)).toHaveLength(1);
      expect(messages.too_large).toContain('9 MB');
    }
  });
});
