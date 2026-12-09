import { ApplePayTokenError, createApplePayTokenDecryptor, type ApplePayTokenDecryptor } from './payment-token';

/**
 * The platform's decryptor, from the deployment's environment (FUT-5370):
 *
 *   APPLE_PAY_PROCESSING_CERT   PEM Payment Processing Certificate of the Payment Platform Integrator ID
 *   APPLE_PAY_PROCESSING_KEY    PEM EC P-256 private key of that certificate
 *
 * `null` while either is missing. Read at call time (a rotation needs no
 * build) and parsed once per certificate value. A pair that does not parse
 * also answers `null`, so the charge path passes every token through as
 * before; the operator learns it from `onUnusable`.
 */
export function platformApplePayTokenDecryptor(options: {
  env: Readonly<Record<string, string | undefined>>;
  onUnusable?: (error: ApplePayTokenError) => void;
}): Pick<ApplePayTokenDecryptor, 'isOurs' | 'decrypt'> {
  let cached: { key: string; decryptor: ApplePayTokenDecryptor | null } | undefined;
  const current = (): ApplePayTokenDecryptor | null => {
    const certificate = options.env.APPLE_PAY_PROCESSING_CERT?.trim();
    const privateKey = options.env.APPLE_PAY_PROCESSING_KEY?.trim();
    if (!certificate || !privateKey) return null;
    const key = `${certificate}\n${privateKey}`;
    if (cached?.key !== key) {
      let decryptor: ApplePayTokenDecryptor | null = null;
      try {
        decryptor = createApplePayTokenDecryptor({ certificate, privateKey });
      } catch (error) {
        if (error instanceof ApplePayTokenError) options.onUnusable?.(error);
        else throw error;
      }
      cached = { key, decryptor };
    }
    return cached.decryptor;
  };
  return {
    isOurs: (raw) => current()?.isOurs(raw) ?? false,
    decrypt: (raw) => {
      const decryptor = current();
      if (!decryptor) throw new ApplePayTokenError('IDENTITY_UNUSABLE', 'No processing certificate is configured');
      return decryptor.decrypt(raw);
    },
  };
}
