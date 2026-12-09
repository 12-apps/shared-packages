import {
  createDecipheriv,
  createHash,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  verify as verifySignature,
  X509Certificate,
  type KeyObject,
} from 'node:crypto';

import { PaymentsError } from '../core/errors';

import { bytesOf, childAt, childrenOf, contentOf, DerError, oidOf, readDer, type DerNode } from './der';

/**
 * Apple Pay payment token decryption, `EC_v1` (FUT-5370).
 *
 * On a store domain registered through the Web Merchant Registration API,
 * Apple encrypts the token to the PLATFORM INTEGRATOR's Payment Processing
 * Certificate (`encryptTo`), whose private key the platform holds — not to the
 * certificate PagBank minted from its own CSR for the platform Merchant ID. So
 * PagBank cannot read those tokens, and the platform decrypts them and charges
 * the network token PagBank's Orders API takes (`network_token` +
 * `token_data.cryptogram`).
 *
 * Apple, "Payment token format reference":
 * https://developer.apple.com/documentation/passkit/payment-token-format-reference
 *
 * 1. `header.publicKeyHash` must be the SHA-256 of OUR certificate's public
 *    key; anything else is another certificate's token ({@link isOurs}), left
 *    to pass through unchanged.
 * 2. The PKCS#7 detached signature over `ephemeralPublicKey ‖ data ‖
 *    transactionId ‖ applicationData` is verified: signed by a leaf carrying
 *    Apple's OID 1.2.840.113635.100.6.29, issued by an intermediate carrying
 *    1.2.840.113635.100.6.2.14, issued by Apple Root CA - G3 (pinned below by
 *    its SHA-256 fingerprint), with a signing time no older than `maxAgeMs`.
 * 3. ECDH(our private key, the ephemeral public key) → NIST SP 800-56A
 *    single-step KDF with SHA-256 over `0x0D ‖ "id-aes256-GCM" ‖ "Apple" ‖
 *    SHA-256(merchant id)` → AES-256-GCM with a 16-byte zero IV.
 *
 * Server-only (`node:crypto`). The decrypted token carries a device account
 * number: it is held in memory for the one charge, never logged, never
 * persisted, never answered to a browser.
 */

export interface ApplePayPaymentData {
  version: string;
  data: string;
  signature: string;
  header: {
    ephemeralPublicKey: string;
    publicKeyHash: string;
    transactionId: string;
    applicationData?: string;
  };
}

/** The decrypted payload, as Apple defines it (`paymentDataType: "3DSecure"`). */
export interface ApplePayDecryptedToken {
  applicationPrimaryAccountNumber: string;
  /** `YYMMDD`. */
  applicationExpirationDate: string;
  currencyCode: string;
  transactionAmount: number;
  deviceManufacturerIdentifier: string;
  paymentDataType: string;
  paymentData: { onlinePaymentCryptogram?: string; eciIndicator?: string };
}

/** The Payment Processing Certificate and its EC P-256 private key, PEM. */
export interface ApplePayProcessingIdentity {
  certificate: string;
  privateKey: string;
}

/**
 * - `MALFORMED`          — not an EC_v1 token, or a field that does not parse
 * - `UNSUPPORTED`        — a version or payment data type this does not read (RSA_v1, EMV)
 * - `SIGNATURE_INVALID`  — the PKCS#7 signature, its chain or its digest does not hold
 * - `EXPIRED`            — signed longer ago than `maxAgeMs` (a replayed token)
 * - `DECRYPTION_FAILED`  — the key agreement or the GCM tag failed
 * - `IDENTITY_UNUSABLE`  — our processing certificate or key does not parse
 */
export type ApplePayTokenFailureCode =
  | 'MALFORMED'
  | 'UNSUPPORTED'
  | 'SIGNATURE_INVALID'
  | 'EXPIRED'
  | 'DECRYPTION_FAILED'
  | 'IDENTITY_UNUSABLE';

/** A token that could not be decrypted. The message names no token content. */
export class ApplePayTokenError extends PaymentsError {
  constructor(
    readonly code: ApplePayTokenFailureCode,
    message: string,
  ) {
    super('ApplePayTokenError', message);
  }
}

export interface ApplePayTokenDecryptor {
  /** Whether the token was encrypted to OUR processing certificate. Never throws. */
  isOurs(paymentData: unknown): boolean;
  /** Verify and decrypt, or throw {@link ApplePayTokenError}. */
  decrypt(paymentData: unknown): ApplePayDecryptedToken;
}

export interface ApplePayTokenDecryptorOptions {
  /** How old a signature may be. Apple recommends a few minutes; 5 by default. */
  maxAgeMs?: number;
  /** The clock, for tests. */
  now?: () => number;
  /** The trust anchor, DER base64 — for tests only. Defaults to Apple Root CA - G3. */
  rootCertificate?: string;
}

/**
 * Apple Root CA - G3, from https://www.apple.com/certificateauthority/AppleRootCA-G3.cer
 * (read 2026-12-09), SHA-256 fingerprint
 * 63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79.
 */
export const APPLE_ROOT_CA_G3 =
  'MIICQzCCAcmgAwIBAgIILcX8iNLFS5UwCgYIKoZIzj0EAwMwZzEbMBkGA1UEAwwSQXBwbGUgUm9vdCBDQSAtIEczMSYwJAYDVQQL' +
  'DB1BcHBsZSBDZXJ0aWZpY2F0aW9uIEF1dGhvcml0eTETMBEGA1UECgwKQXBwbGUgSW5jLjELMAkGA1UEBhMCVVMwHhcNMTQwNDMw' +
  'MTgxOTA2WhcNMzkwNDMwMTgxOTA2WjBnMRswGQYDVQQDDBJBcHBsZSBSb290IENBIC0gRzMxJjAkBgNVBAsMHUFwcGxlIENlcnRp' +
  'ZmljYXRpb24gQXV0aG9yaXR5MRMwEQYDVQQKDApBcHBsZSBJbmMuMQswCQYDVQQGEwJVUzB2MBAGByqGSM49AgEGBSuBBAAiA2IA' +
  'BJjpLz1AcqTtkyJygRMc3RCV8cWjTnHcFBbZDuWmBSp3ZHtfTjjTuxxEtX/1H7YyYl3J6YRbTzBPEVoA/VhYDKX1DyxNB0cTddqX' +
  'l5dvMVztK517IDvYuVTZXpmkOlEKMaNCMEAwHQYDVR0OBBYEFLuw3qFYM4iapIqZ3r6966/ayySrMA8GA1UdEwEB/wQFMAMBAf8w' +
  'DgYDVR0PAQH/BAQDAgEGMAoGCCqGSM49BAMDA2gAMGUCMQCD6cHEFl4aXTQY2e3v9GwOAEZLuN+yRhHFD/3meoyhpmvOwgPUnPWT' +
  'xnS4at+qIxUCMG1mihDK1A3UT82NQz60imOlM27jbdoXt2QfyFMm+YhidDkLF1vLUagM6BgD56KyKA==';

const APPLE_ROOT_CA_G3_SHA256 = '63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79';

/** Apple's leaf (payment token signing) and intermediate (Apple Application Integration CA - G3) marker extensions. */
export const APPLE_LEAF_OID = '1.2.840.113635.100.6.29';
export const APPLE_INTERMEDIATE_OID = '1.2.840.113635.100.6.2.14';
/** The merchant identifier field of a Payment Processing Certificate. */
const MERCHANT_ID_OID = '1.2.840.113635.100.6.32';
const OID_SIGNED_DATA = '1.2.840.113549.1.7.2';
const OID_MESSAGE_DIGEST = '1.2.840.113549.1.9.4';
const OID_SIGNING_TIME = '1.2.840.113549.1.9.5';
const DEFAULT_MAX_AGE_MS = 5 * 60_000;

function fail(code: ApplePayTokenFailureCode, message: string): never {
  throw new ApplePayTokenError(code, message);
}

function paymentDataOf(raw: unknown): ApplePayPaymentData {
  const value = typeof raw === 'string' ? safeJson(raw) : raw;
  if (!value || typeof value !== 'object') fail('MALFORMED', 'The payment data is not an object');
  const record = value as Record<string, unknown>;
  const header = record.header as Record<string, unknown> | undefined;
  const fields = [record.version, record.data, record.signature, header?.ephemeralPublicKey, header?.publicKeyHash, header?.transactionId];
  if (!header || fields.some((field) => typeof field !== 'string' || field === '')) fail('MALFORMED', 'The payment data lacks a required field');
  if (record.version !== 'EC_v1') fail('UNSUPPORTED', `Version ${String(record.version).slice(0, 16)} is not supported`);
  return value as ApplePayPaymentData;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function base64(text: string, field: string): Buffer {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(text)) fail('MALFORMED', `${field} is not base64`);
  return Buffer.from(text, 'base64');
}

function hex(text: string, field: string): Buffer {
  if (!/^(?:[0-9a-fA-F]{2})*$/.test(text)) fail('MALFORMED', `${field} is not hex`);
  return Buffer.from(text, 'hex');
}

/** The extension values of a certificate, by OID (the `extnValue` OCTET STRING's content). */
function extensionsOf(certificate: X509Certificate): Map<string, Uint8Array> {
  const tbs = childAt(readDer(certificate.raw), 0);
  const explicit = childrenOf(tbs).find((node) => node.tag === 0xa3);
  const found = new Map<string, Uint8Array>();
  if (!explicit) return found;
  for (const extension of childrenOf(childAt(explicit, 0))) {
    const parts = childrenOf(extension);
    const value = parts[parts.length - 1];
    if (parts[0] && value) found.set(oidOf(parts[0]), contentOf(value));
  }
  return found;
}

/**
 * The `partyVInfo` of the KDF: SHA-256 of the merchant identifier, which the
 * processing certificate carries as 64 hex characters in its 6.32 extension
 * (wrapped in a string type by some issuers).
 */
function merchantIdHash(certificate: X509Certificate): Buffer {
  const raw = extensionsOf(certificate).get(MERCHANT_ID_OID);
  if (!raw) fail('IDENTITY_UNUSABLE', 'The processing certificate has no merchant identifier extension');
  let text = Buffer.from(raw).toString('latin1');
  if ([0x0c, 0x13, 0x16].includes(raw[0]!)) text = Buffer.from(contentOf(readDer(raw))).toString('latin1');
  const match = /[0-9a-fA-F]{64}/.exec(text);
  if (!match) fail('IDENTITY_UNUSABLE', 'The processing certificate\'s merchant identifier is not a SHA-256 hex digest');
  return Buffer.from(match[0], 'hex');
}

/** UTCTime / GeneralizedTime → epoch ms. */
function timeOf(node: DerNode): number {
  const text = Buffer.from(contentOf(node)).toString('latin1');
  const match = node.tag === 0x17 ? /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(text) : /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(text);
  if (!match) fail('MALFORMED', 'The signing time does not parse');
  const year = node.tag === 0x17 ? 2000 + Number(match[1]) : Number(match[1]);
  return Date.UTC(year, Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]), Number(match[6]));
}

interface SignedParts {
  certificates: X509Certificate[];
  signedAttributes: Uint8Array;
  attributes: Map<string, DerNode>;
  signature: Uint8Array;
}

/** The pieces of the detached PKCS#7 `SignedData` that the verification reads. */
function signedPartsOf(signature: Buffer): SignedParts {
  const contentInfo = readDer(signature);
  if (oidOf(childAt(contentInfo, 0, 0x06)) !== OID_SIGNED_DATA) fail('SIGNATURE_INVALID', 'The signature is not a PKCS#7 SignedData');
  const signedData = childAt(childAt(contentInfo, 1, 0xa0), 0, 0x30);
  const parts = childrenOf(signedData);
  const certificateSet = parts.find((node) => node.tag === 0xa0);
  const signerInfos = parts[parts.length - 1];
  if (!certificateSet || !signerInfos || signerInfos.tag !== 0x31) fail('SIGNATURE_INVALID', 'The signature carries no certificates or signer');
  const certificates = childrenOf(certificateSet).map((node) => new X509Certificate(Buffer.from(bytesOf(node))));
  return { certificates, ...signerOf(childAt(signerInfos, 0, 0x30)) };
}

/** The one SignerInfo's signed attributes (re-tagged as the SET they are signed as) and signature. */
function signerOf(signer: DerNode): Omit<SignedParts, 'certificates'> {
  const signerParts = childrenOf(signer);
  const attributesNode = signerParts.find((node) => node.tag === 0xa0);
  const signatureNode = signerParts[signerParts.length - 1];
  if (!attributesNode || !signatureNode || signatureNode.tag !== 0x04) fail('SIGNATURE_INVALID', 'The signer has no signed attributes');
  // The signature covers the attributes encoded as a DER SET, not as the [0] IMPLICIT that carries them.
  const signedAttributes = Buffer.from(bytesOf(attributesNode));
  signedAttributes[0] = 0x31;
  const attributes = new Map<string, DerNode>();
  for (const attribute of childrenOf(attributesNode)) {
    const [oid, values] = childrenOf(attribute);
    if (oid && values) attributes.set(oidOf(oid), childAt(values, 0));
  }
  return { signedAttributes, attributes, signature: contentOf(signatureNode) };
}

function verifyChain(certificates: X509Certificate[], root: X509Certificate, signedAt: number): X509Certificate {
  const marked = (oid: string) => certificates.find((certificate) => extensionsOf(certificate).has(oid));
  const leaf = marked(APPLE_LEAF_OID);
  const intermediate = marked(APPLE_INTERMEDIATE_OID);
  if (!leaf || !intermediate) fail('SIGNATURE_INVALID', 'The signature lacks Apple\'s leaf or intermediate certificate');
  if (!leaf.verify(intermediate.publicKey) || !intermediate.verify(root.publicKey)) fail('SIGNATURE_INVALID', 'The certificate chain does not lead to Apple Root CA - G3');
  for (const certificate of [leaf, intermediate]) {
    if (signedAt < Date.parse(certificate.validFrom) || signedAt > Date.parse(certificate.validTo)) {
      fail('SIGNATURE_INVALID', 'A certificate of the chain was not valid at signing time');
    }
  }
  return leaf;
}

/** Step 2: the signature, its chain, its digest and its age. */
function verifyToken(paymentData: ApplePayPaymentData, root: X509Certificate, now: number, maxAgeMs: number): void {
  let parts: SignedParts;
  try {
    parts = signedPartsOf(base64(paymentData.signature, 'signature'));
  } catch (error) {
    if (error instanceof ApplePayTokenError) throw error;
    if (error instanceof DerError) fail('SIGNATURE_INVALID', `The signature does not parse (${error.message})`);
    return fail('SIGNATURE_INVALID', 'The signature\'s certificates do not parse');
  }
  const timeNode = parts.attributes.get(OID_SIGNING_TIME);
  const digestNode = parts.attributes.get(OID_MESSAGE_DIGEST);
  if (!timeNode || !digestNode) fail('SIGNATURE_INVALID', 'The signature lacks its signing time or message digest');
  const signedAt = timeOf(timeNode);
  // A signing time in the future is held to the same window: clock skew, never a replay key.
  if (Math.abs(now - signedAt) > maxAgeMs) fail('EXPIRED', 'The token was signed outside the freshness window');
  const leaf = verifyChain(parts.certificates, root, signedAt);
  const { header } = paymentData;
  const content = Buffer.concat([
    base64(header.ephemeralPublicKey, 'ephemeralPublicKey'),
    base64(paymentData.data, 'data'),
    hex(header.transactionId, 'transactionId'),
    hex(header.applicationData ?? '', 'applicationData'),
  ]);
  if (!createHash('sha256').update(content).digest().equals(Buffer.from(contentOf(digestNode)))) {
    fail('SIGNATURE_INVALID', 'The message digest does not match the token');
  }
  if (!verifySignature('sha256', parts.signedAttributes, leaf.publicKey, parts.signature)) {
    fail('SIGNATURE_INVALID', 'The signature does not verify');
  }
}

/** Step 3: ECDH, the KDF and AES-256-GCM. */
function decryptData(paymentData: ApplePayPaymentData, key: KeyObject, partyV: Buffer): ApplePayDecryptedToken {
  let plain: Buffer;
  try {
    const ephemeral = createPublicKey({ key: base64(paymentData.header.ephemeralPublicKey, 'ephemeralPublicKey'), format: 'der', type: 'spki' });
    const shared = diffieHellman({ privateKey: key, publicKey: ephemeral });
    const symmetric = createHash('sha256')
      .update(Buffer.from([0, 0, 0, 1]))
      .update(shared)
      .update(Buffer.from([0x0d]))
      .update('id-aes256-GCM')
      .update('Apple')
      .update(partyV)
      .digest();
    const sealed = base64(paymentData.data, 'data');
    if (sealed.length <= 16) fail('MALFORMED', 'The data is too short');
    const decipher = createDecipheriv('aes-256-gcm', symmetric, Buffer.alloc(16));
    decipher.setAuthTag(sealed.subarray(sealed.length - 16));
    plain = Buffer.concat([decipher.update(sealed.subarray(0, sealed.length - 16)), decipher.final()]);
  } catch (error) {
    if (error instanceof ApplePayTokenError) throw error;
    return fail('DECRYPTION_FAILED', 'The token does not decrypt with the processing key');
  }
  const token = safeJson(plain.toString('utf8')) as ApplePayDecryptedToken | null;
  if (!token || typeof token.applicationPrimaryAccountNumber !== 'string' || typeof token.applicationExpirationDate !== 'string') {
    fail('MALFORMED', 'The decrypted payload is not a payment token');
  }
  if (token.paymentDataType !== '3DSecure') fail('UNSUPPORTED', 'Only 3DSecure payment data is supported');
  return token;
}

/** The SHA-256 of a certificate's public key (DER SPKI), base64 — what `header.publicKeyHash` names. */
export function applePayPublicKeyHash(certificatePem: string): string {
  const spki = new X509Certificate(certificatePem).publicKey.export({ format: 'der', type: 'spki' });
  return createHash('sha256').update(spki).digest('base64');
}

/**
 * The decryptor for ONE processing certificate. Construction parses the
 * certificate and key once and refuses an unusable pair with
 * `IDENTITY_UNUSABLE`.
 */
export function createApplePayTokenDecryptor(
  identity: ApplePayProcessingIdentity,
  options: ApplePayTokenDecryptorOptions = {},
): ApplePayTokenDecryptor {
  let certificate: X509Certificate;
  let key: KeyObject;
  try {
    certificate = new X509Certificate(identity.certificate);
    key = createPrivateKey(identity.privateKey);
  } catch {
    return fail('IDENTITY_UNUSABLE', 'The processing certificate or key does not parse');
  }
  if (!certificate.checkPrivateKey(key)) fail('IDENTITY_UNUSABLE', 'The processing key does not match its certificate');
  const ourHash = applePayPublicKeyHash(identity.certificate);
  const partyV = merchantIdHash(certificate);
  const root = new X509Certificate(Buffer.from(options.rootCertificate ?? APPLE_ROOT_CA_G3, 'base64'));
  if (!options.rootCertificate && root.fingerprint256 !== APPLE_ROOT_CA_G3_SHA256) fail('IDENTITY_UNUSABLE', 'The pinned Apple root does not match its fingerprint');
  const now = options.now ?? Date.now;
  const maxAgeMs = options.maxAgeMs ?? DEFAULT_MAX_AGE_MS;

  return {
    isOurs(raw) {
      try {
        return paymentDataOf(raw).header.publicKeyHash === ourHash;
      } catch {
        return false;
      }
    },
    decrypt(raw) {
      const paymentData = paymentDataOf(raw);
      if (paymentData.header.publicKeyHash !== ourHash) fail('MALFORMED', 'The token was encrypted to another certificate');
      verifyToken(paymentData, root, now(), maxAgeMs);
      return decryptData(paymentData, key, partyV);
    },
  };
}

