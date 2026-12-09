import { execFileSync } from 'node:child_process';
import { createCipheriv, createHash, createPublicKey, diffieHellman, generateKeyPairSync, X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import {
  APPLE_INTERMEDIATE_OID,
  APPLE_LEAF_OID,
  ApplePayTokenError,
  applePayPublicKeyHash,
  createApplePayTokenDecryptor,
  type ApplePayPaymentData,
} from '../payment-token';
import { platformApplePayTokenDecryptor } from '../platform-token';

/**
 * EC_v1 decryption (FUT-5370) against a token built here exactly as Apple
 * builds one: a throwaway root → intermediate (6.2.14) → leaf (6.29) chain
 * minted by `openssl` in a temp directory that is removed afterwards, a
 * processing certificate carrying a merchant id (6.32), an ephemeral ECDH key,
 * the KDF, AES-256-GCM, and a detached CMS signature with a signing time. No
 * key is committed; nothing reaches the network.
 */

/* eslint-disable test-flakiness/no-unmocked-fs --
   the real file system IS the fixture: openssl issues a CA chain and signs a
   CMS detached signature only from key files, so they live in a private
   mkdtemp directory of this run, removed in afterAll. Nothing is shared
   between runs or read back from anywhere else. */
const dir = mkdtempSync(join(tmpdir(), 'apple-pay-token-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function openssl(args: string[]): void {
  execFileSync('openssl', args, { cwd: dir, stdio: ['ignore', 'ignore', 'pipe'] });
}

function issue(name: string, issuer: string | null, extensions: string): void {
  openssl(['ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', `${name}.key`]);
  writeFileSync(join(dir, `${name}.ext`), extensions);
  if (!issuer) {
    openssl(['req', '-x509', '-new', '-key', `${name}.key`, '-subj', `/CN=${name}`, '-days', '2', '-out', `${name}.pem`, '-addext', 'basicConstraints=critical,CA:TRUE']);
    return;
  }
  openssl(['req', '-new', '-key', `${name}.key`, '-subj', `/CN=${name}`, '-out', `${name}.csr`]);
  openssl(['x509', '-req', '-in', `${name}.csr`, '-CA', `${issuer}.pem`, '-CAkey', `${issuer}.key`, '-CAcreateserial', '-days', '2', '-extfile', `${name}.ext`, '-out', `${name}.pem`]);
}

const MERCHANT_HASH = createHash('sha256').update('platform.integrator.example').digest('hex');

issue('root', null, '');
issue('intermediate', 'root', `basicConstraints=critical,CA:TRUE\n${APPLE_INTERMEDIATE_OID}=ASN1:NULL\n`);
issue('leaf', 'intermediate', `${APPLE_LEAF_OID}=ASN1:NULL\n`);
issue('processing', 'root', `1.2.840.113635.100.6.32=ASN1:UTF8String:${MERCHANT_HASH}\n`);
issue('other', 'root', `1.2.840.113635.100.6.32=ASN1:UTF8String:${MERCHANT_HASH}\n`);

const read = (file: string): string => readFileSync(join(dir, file), 'utf8');
const ROOT = new X509Certificate(read('root.pem')).raw.toString('base64');
const PROCESSING = { certificate: read('processing.pem'), privateKey: read('processing.key') };

const DECRYPTED = {
  applicationPrimaryAccountNumber: '4817499999999999',
  applicationExpirationDate: '291231',
  currencyCode: '986',
  transactionAmount: 2590,
  deviceManufacturerIdentifier: '040010030273',
  paymentDataType: '3DSecure',
  paymentData: { onlinePaymentCryptogram: 'AOGhB4bv4KHjAAJ+3x5sAoABFA==', eciIndicator: '5' },
};

/** A token encrypted to `certificate`, signed by the test leaf. */
function tokenFor(certificate: string, payload: object = DECRYPTED): ApplePayPaymentData {
  const ephemeral = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const shared = diffieHellman({ privateKey: ephemeral.privateKey, publicKey: new X509Certificate(certificate).publicKey });
  const key = createHash('sha256')
    .update(Buffer.from([0, 0, 0, 1]))
    .update(shared)
    .update(Buffer.from([0x0d]))
    .update('id-aes256-GCM')
    .update('Apple')
    .update(Buffer.from(MERCHANT_HASH, 'hex'))
    .digest();
  const cipher = createCipheriv('aes-256-gcm', key, Buffer.alloc(16));
  const data = Buffer.concat([cipher.update(JSON.stringify(payload)), cipher.final(), cipher.getAuthTag()]);
  const ephemeralPublicKey = ephemeral.publicKey.export({ format: 'der', type: 'spki' });
  const transactionId = 'c1caf5ae72f0039a82bad92b828363734f85bf2f9cadf193d1bad9ddcb60a795';
  writeFileSync(join(dir, 'content.bin'), Buffer.concat([ephemeralPublicKey, data, Buffer.from(transactionId, 'hex')]));
  openssl(['cms', '-sign', '-binary', '-md', 'sha256', '-in', 'content.bin', '-signer', 'leaf.pem', '-inkey', 'leaf.key', '-certfile', 'intermediate.pem', '-outform', 'DER', '-out', 'signature.der']);
  return {
    version: 'EC_v1',
    data: data.toString('base64'),
    signature: readFileSync(join(dir, 'signature.der')).toString('base64'),
    header: { ephemeralPublicKey: ephemeralPublicKey.toString('base64'), publicKeyHash: applePayPublicKeyHash(certificate), transactionId },
  };
}

/* eslint-enable test-flakiness/no-unmocked-fs */

function codeOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    if (error instanceof ApplePayTokenError) return error.code;
    throw error;
  }
  return 'no error';
}

const ourDecryptor = () => createApplePayTokenDecryptor(PROCESSING, { rootCertificate: ROOT });

/**
 * A decryptor whose clock is `minutes` away from the real one. The token is
 * signed by openssl at the real wall-clock time, so the freshness window can
 * only be tested against that same clock.
 */
function decryptorAt(minutes: number) {
  // eslint-disable-next-line test-flakiness/no-random-data -- the real clock IS the subject: openssl signs at it
  const signedAround = Date.now();
  return createApplePayTokenDecryptor(PROCESSING, { rootCertificate: ROOT, now: () => signedAround + minutes * 60_000 });
}

describe('Apple Pay EC_v1 token decryption', () => {
  it('verifies and decrypts a token encrypted to our processing certificate, as a string or an object', () => {
    const decryptor = ourDecryptor();
    const token = tokenFor(PROCESSING.certificate);

    expect(decryptor.isOurs(token)).toBe(true);
    expect(decryptor.decrypt(token)).toEqual(DECRYPTED);
    expect(decryptor.decrypt(JSON.stringify(token))).toEqual(DECRYPTED);
  });

  it('leaves another certificate\'s token alone: not ours, and refused if asked to decrypt', () => {
    const decryptor = ourDecryptor();
    const token = tokenFor(read('other.pem'));

    expect(decryptor.isOurs(token)).toBe(false);
    expect(codeOf(() => decryptor.decrypt(token))).toBe('MALFORMED');
  });

  it('refuses a token whose data was altered after signing', () => {
    const token = tokenFor(PROCESSING.certificate);
    const original = Buffer.from(token.data, 'base64');
    const altered = Buffer.concat([Buffer.from([original[0]! ^ 0xff]), original.subarray(1)]);

    expect(codeOf(() => ourDecryptor().decrypt({ ...token, data: altered.toString('base64') }))).toBe('SIGNATURE_INVALID');
  });

  it('refuses a token signed longer ago than the allowed age (a replay)', () => {
    const late = decryptorAt(10);

    expect(codeOf(() => late.decrypt(tokenFor(PROCESSING.certificate)))).toBe('EXPIRED');
  });

  it('refuses a token signed further in the future than the allowed age', () => {
    const early = decryptorAt(-10);

    expect(codeOf(() => early.decrypt(tokenFor(PROCESSING.certificate)))).toBe('EXPIRED');
  });

  it('refuses a chain that does not lead to the trusted root', () => {
    const pinnedApple = createApplePayTokenDecryptor(PROCESSING);

    expect(codeOf(() => pinnedApple.decrypt(tokenFor(PROCESSING.certificate)))).toBe('SIGNATURE_INVALID');
  });

  it('refuses an RSA_v1 token and a non-object without decrypting anything', () => {
    const decryptor = ourDecryptor();
    const token = tokenFor(PROCESSING.certificate);

    expect(codeOf(() => decryptor.decrypt({ ...token, version: 'RSA_v1' }))).toBe('UNSUPPORTED');
    expect(codeOf(() => decryptor.decrypt('not json'))).toBe('MALFORMED');
    expect(decryptor.isOurs('not json')).toBe(false);
  });

  it('refuses a key that does not belong to the certificate when built', () => {
    expect(codeOf(() => createApplePayTokenDecryptor({ certificate: PROCESSING.certificate, privateKey: read('leaf.key') }))).toBe('IDENTITY_UNUSABLE');
  });

  it('platformApplePayTokenDecryptor: nothing is ours until both variables are set', () => {
    const env: Record<string, string | undefined> = {};
    const platform = platformApplePayTokenDecryptor({ env });

    expect(platform.isOurs(tokenFor(PROCESSING.certificate))).toBe(false);
    expect(codeOf(() => platform.decrypt('{}'))).toBe('IDENTITY_UNUSABLE');
    env.APPLE_PAY_PROCESSING_CERT = PROCESSING.certificate;
    env.APPLE_PAY_PROCESSING_KEY = PROCESSING.privateKey;
    expect(platform.isOurs(tokenFor(PROCESSING.certificate))).toBe(true);
  });

  it('platformApplePayTokenDecryptor: an unusable pair is reported and passes every token through', () => {
    const reported: string[] = [];
    const platform = platformApplePayTokenDecryptor({
      env: { APPLE_PAY_PROCESSING_CERT: PROCESSING.certificate, APPLE_PAY_PROCESSING_KEY: read('leaf.key') },
      onUnusable: (error) => reported.push(error.code),
    });

    expect(platform.isOurs(tokenFor(PROCESSING.certificate))).toBe(false);
    expect(reported).toEqual(['IDENTITY_UNUSABLE']);
  });
});

// The public key the ephemeral key agreement runs against must be the processing certificate's.
it('the test processing certificate carries an EC P-256 key', () => {
  expect(createPublicKey(PROCESSING.certificate).asymmetricKeyDetails?.namedCurve).toBe('prime256v1');
});
