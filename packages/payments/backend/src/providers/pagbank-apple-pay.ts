import type { ApplePayDecryptedToken } from '../apple-pay/payment-token';
import { ChargeDeclinedError } from '../core/errors';
import type { ChargeInput } from '../core/types';

import { NAME } from './pagbank-http';
import type { PagbankOptions } from './pagbank-payloads';

/**
 * The PagBank half of FUT-5370: an Apple Pay token the platform decrypted,
 * charged as the network token PagBank's Orders API takes. Its own module so
 * `pagbank.ts` stays within its size budget.
 */

type Tokens = NonNullable<PagbankOptions['applePayTokens']>;

/** The Apple Pay token's key and the decryptor that owns it, or null when it is not the platform's. */
function ourKey(card: NonNullable<ChargeInput['card']> | undefined, options: PagbankOptions): { key: string; tokens: Tokens } | null {
  const wallet = card?.wallet;
  const tokens = options.applePayTokens;
  if (!tokens || wallet?.type !== 'APPLE_PAY') return null;
  return tokens.isOurs(wallet.key) ? { key: wallet.key, tokens } : null;
}

/** Decrypt, turning any failure into a card refusal raised before anything is sent. */
function decryptOrDecline({ key, tokens }: { key: string; tokens: Tokens }): ApplePayDecryptedToken {
  try {
    return tokens.decrypt(key);
  } catch (error) {
    throw new ChargeDeclinedError(NAME, 'INVALID_CARD', error instanceof Error ? error.message : undefined, { cause: error });
  }
}

/** An Apple Pay token the PLATFORM decrypted (FUT-5370), as PagBank's network-token fields. */
export interface DecryptedWallet {
  card: {
    network_token: string;
    exp_month: string;
    exp_year: string;
    token_data: { wallet: 'APPLE_PAY'; cryptogram: string };
  };
  /** The ECI Apple returned, when it returned one (Mastercard tokens usually omit it). */
  eci: string | null;
}

/**
 * An Apple Pay token encrypted to the PLATFORM's processing certificate
 * (FUT-5370) — the tokens of a store domain registered through the Web
 * Merchant Registration API — decrypted and sent as a network token:
 * `network_token` + `token_data { wallet: APPLE_PAY, cryptogram }`, the
 * "token de bandeira" fields of PagBank's Orders API. Any other Apple Pay
 * token (the ones the platform Merchant ID gets on the platform's own domain,
 * encrypted to the certificate PagBank minted from its CSR) is NOT ours: it
 * passes through as `card.wallet.key`, exactly as before.
 *
 * A token that is ours and does not verify or decrypt is refused BEFORE
 * anything is sent, as a card refusal the buyer can act on (try another way).
 */
export function decryptedWallet(card: NonNullable<ChargeInput['card']> | undefined, options: PagbankOptions): DecryptedWallet | undefined {
  const ours = ourKey(card, options);
  if (ours === null) return undefined;
  const token = decryptOrDecline(ours);
  const expiry = token.applicationExpirationDate;
  const cryptogram = token.paymentData.onlinePaymentCryptogram;
  if (!/^\d{6}$/.test(expiry) || !cryptogram) {
    throw new ChargeDeclinedError(NAME, 'INVALID_CARD', 'The Apple Pay token carries no expiry or cryptogram');
  }
  return {
    card: {
      network_token: token.applicationPrimaryAccountNumber,
      exp_month: expiry.slice(2, 4),
      exp_year: `20${expiry.slice(0, 2)}`,
      token_data: { wallet: 'APPLE_PAY', cryptogram },
    },
    eci: token.paymentData.eciIndicator ?? null,
  };
}
