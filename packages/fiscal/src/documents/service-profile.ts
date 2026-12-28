/**
 * The profile half of the document service: the emitter profile, the
 * certificate upload and the issuing points. A secret is encrypted through the
 * host's cipher the moment it arrives, and only its ciphertext is stored. The
 * reads every step of the service starts with are here too.
 */

import type { FiscalContext, FiscalDocumentsConfig } from "./context";
import { FiscalDocumentError } from "./errors";
import type { Cipher } from "./ports";
import type { CertificateUpload, EmitterProfileInput, IssuingPointInput } from "./profile-input";
import type { EmitterProfile, IssuingPoint } from "./profile";
import type { FiscalDocument } from "./types";

/** What the host learns from an A1 without this package parsing PKCS#12. */
export interface CertificateFacts {
  /** `notAfter`, ISO 8601. */
  readonly expiresAt: string;
}

export interface FiscalDocumentsServiceConfig extends FiscalDocumentsConfig {
  /** Encrypts the certificate, its password and the CSC on arrival. */
  readonly cipher: Cipher;
  /**
   * Reads the expiry out of an uploaded A1; throws when the file does not
   * open with the password. The host's: Node's crypto cannot open every A1
   * (most issued before 2023 use RC2-40), and this package adds no parser.
   */
  readonly readCertificate: (certificate: CertificateUpload) => Promise<CertificateFacts>;
}

export interface Deps {
  readonly ctx: FiscalContext;
  readonly config: FiscalDocumentsServiceConfig;
}

/** The profile of an owner that issues its documents here; any other policy is refused. */
export async function issuingProfile({ ctx }: Deps, ownerId: string) {
  const profile = await ctx.requireProfile(ownerId);
  if (profile.documentPolicy !== "ISSUED_HERE") {
    throw new FiscalDocumentError("NOT_ISSUABLE", `owner ${ownerId}'s documentPolicy is ${profile.documentPolicy}.`);
  }
  return profile;
}

export async function requireDocument({ config }: Deps, ownerId: string, documentId: string): Promise<FiscalDocument> {
  const document = await config.store.getDocument(ownerId, documentId);
  if (document === null) throw new FiscalDocumentError("NOT_FOUND", `owner ${ownerId} has no document ${documentId}.`);
  return document;
}

type Csc = Pick<EmitterProfile, "cscId" | "cscCiphertext">;

/**
 * The CSC a save leaves: its id and token are one secret, so a new id needs
 * its token, a token needs an id, and no id clears both. A CSC belongs to a
 * CNPJ: when that changes, the stored one is dropped and only one sent whole
 * stays.
 */
async function cscFor(
  config: FiscalDocumentsServiceConfig,
  stored: EmitterProfile | null,
  input: Pick<EmitterProfileInput, "cnpj" | "cscId" | "cscToken">,
): Promise<Csc> {
  const { cscId, cscToken } = input;
  if (cscToken !== null) {
    if (cscId === null) throw new FiscalDocumentError("INVALID_INPUT", "cscId is required with cscToken.");
    return { cscId, cscCiphertext: await config.cipher.encrypt(cscToken) };
  }
  if (cscId === null) return { cscId: null, cscCiphertext: null };
  if (cscId !== stored?.cscId) throw new FiscalDocumentError("INVALID_INPUT", "cscToken is required with a new cscId.");
  return stored.cnpj === input.cnpj ? { cscId, cscCiphertext: stored.cscCiphertext } : { cscId: null, cscCiphertext: null };
}

type Certificate = Pick<EmitterProfile, "certificateCiphertext" | "certificatePasswordCiphertext" | "certificateExpiresAt">;

/** The certificate a save leaves: the stored one, or none under another CNPJ. */
function certificateFor(stored: EmitterProfile | null, cnpj: string): Certificate {
  if (stored?.cnpj !== cnpj) return { certificateCiphertext: null, certificatePasswordCiphertext: null, certificateExpiresAt: null };
  const { certificateCiphertext, certificatePasswordCiphertext, certificateExpiresAt } = stored;
  return { certificateCiphertext, certificatePasswordCiphertext, certificateExpiresAt };
}

/** Save the profile. A new CNPJ starts with no certificate: the old one's signs nothing for it. */
export async function saveProfile({ ctx, config }: Deps, ownerId: string, input: EmitterProfileInput): Promise<EmitterProfile> {
  const stored = await config.store.getProfile(ownerId);
  const fields = Object.fromEntries(Object.entries(input).filter(([key]) => key !== "cscToken")) as Omit<EmitterProfileInput, "cscToken">;
  const profile: EmitterProfile = {
    ...fields,
    ownerId,
    ...certificateFor(stored, input.cnpj),
    ...(await cscFor(config, stored, input)),
    updatedAt: ctx.nowIso(),
  };
  await config.store.saveProfile(profile, { cnpj: stored?.cnpj ?? null });
  return profile;
}

export async function uploadCertificate({ ctx, config }: Deps, ownerId: string, certificate: CertificateUpload): Promise<EmitterProfile> {
  const stored = await ctx.requireProfile(ownerId);
  let facts: CertificateFacts;
  try {
    facts = await config.readCertificate(certificate);
  } catch {
    // The reader's own message may quote what it was given; this one never does.
    throw new FiscalDocumentError("INVALID_INPUT", "the certificate does not open with that password.");
  }
  const profile: EmitterProfile = {
    ...stored,
    certificateCiphertext: await config.cipher.encrypt(certificate.pfxBase64),
    certificatePasswordCiphertext: await config.cipher.encrypt(certificate.password),
    certificateExpiresAt: facts.expiresAt,
    updatedAt: ctx.nowIso(),
  };
  // The CNPJ may have changed while the file was read: this certificate was for the one before.
  await config.store.saveProfile(profile, { cnpj: stored.cnpj });
  return profile;
}

export async function createIssuingPoint({ ctx, config }: Deps, ownerId: string, input: IssuingPointInput): Promise<IssuingPoint> {
  const profile = await ctx.requireProfile(ownerId);
  if (input.model === "NFE" && input.contingencySeries !== null) {
    throw new FiscalDocumentError("INVALID_INPUT", "an NF-e issuing point has no contingency series: the service has no offline NF-e path.");
  }
  const point: IssuingPoint = {
    id: input.id,
    ownerId,
    model: input.model,
    onlineSeries: input.onlineSeries,
    contingencySeries: input.contingencySeries,
    createdAt: ctx.nowIso(),
  };
  await config.store.createIssuingPoint(point, profile.cnpj, { online: input.firstOnlineNumber, contingency: input.firstContingencyNumber });
  return point;
}
