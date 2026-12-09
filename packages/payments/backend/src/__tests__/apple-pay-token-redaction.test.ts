import { describe, expect, it } from 'vitest';

import { redactValue } from '../core/traffic-recorder';
import { snapshotOf } from '../providers/pagbank-http';

/**
 * A decrypted Apple Pay token (FUT-5370) reaches PagBank as a network-token
 * charge: the device card number and its one-time cryptogram. Neither may be
 * written to a failure snapshot or a traffic recording.
 */
const charge = {
  reference_id: 'order-1',
  payment_method: {
    type: 'CREDIT_CARD',
    card: {
      network_token: '4111111111111111',
      exp_month: 12,
      exp_year: 2030,
      token_data: { wallet: 'APPLE_PAY', cryptogram: 'one-time-cryptogram' },
    },
    authentication_method: { type: 'INAPP', eci: '07' },
  },
};

describe('a decrypted Apple Pay charge in the evidence', () => {
  it('given a refused charge, then its snapshot hides the network token and the cryptogram', () => {
    const snapshot = snapshotOf('https://api.pagseguro.com/orders', { method: 'POST', body: charge });
    const text = JSON.stringify(snapshot.body);
    expect(text).not.toContain('4111111111111111');
    expect(text).not.toContain('one-time-cryptogram');
    expect(text).toContain('APPLE_PAY');
    expect(text).toContain('"eci":"07"');
  });

  it('given a recorded call, then the network token and the cryptogram are removed and the wallet survives', () => {
    const text = JSON.stringify(redactValue(charge));
    expect(text).not.toContain('4111111111111111');
    expect(text).not.toContain('one-time-cryptogram');
    expect(text).toContain('APPLE_PAY');
  });
});
