/**
 * The Issuer port: what the document service asks of whoever talks to SEFAZ,
 * and (`Issuer.nfse`) what a host asks of whoever talks to the Sefin Nacional
 * API for an NFS-e.
 * The first (and today only) adapter is the fiscal service in this package's
 * `sidecar/` folder (`./sidecar`). A call never throws for a failure the
 * service classified: it answers `{ ok: false, error }` with the service's
 * class (`REJECTED`, `RETRYABLE`, `CONTINGENCY`, `AUTH`, `INVALID`,
 * `INTERNAL`), and the document service maps that onto the state machine.
 *
 * The certificate and the CSC travel with each call (the service is
 * stateless) inside {@link SigningMaterial}, built by the signing identity
 * for this one call and dropped with it.
 */

import type { SefazDocumentModel } from "../documents/types";
import type { LinkedTransaction, SaleForDocument } from "../sale/types";
import type {
  CancelledDocument,
  CancelledNfse,
  ContingencyEntry,
  ContingencySignedDocument,
  Csc,
  InutilizedRange,
  IssuedDocument,
  IssuedNfse,
  LookedUpDocument,
  LookedUpNfse,
  NfseCancelReason,
  NfseDps,
  RegisteredPaymentLink,
  SefazEnvironment,
  SidecarErrorBody,
  SidecarHealth,
  SigningCertificate,
} from "../sidecar/types";

/** What signs one call: the A1 and, for an NFC-e, the CSC. Never stored, never logged. */
export interface SigningMaterial {
  readonly certificate: SigningCertificate;
  readonly csc: Csc | null;
}

/** A failed call, classified. The service's error body, verbatim. */
export type IssuerFailure = SidecarErrorBody["error"];

export type IssuerOutcome<T> = { readonly ok: true; readonly answer: T } | { readonly ok: false; readonly error: IssuerFailure };

interface Call {
  readonly environment: SefazEnvironment;
  readonly signing: SigningMaterial;
}

export interface IssueCall extends Call {
  readonly model: SefazDocumentModel;
  readonly document: SaleForDocument;
}

export interface SignContingencyCall extends Call {
  readonly document: SaleForDocument;
  readonly contingency: ContingencyEntry;
}

export interface TransmitCall extends Call {
  readonly model: SefazDocumentModel;
  readonly signedXml: string;
}

export interface CancelCall extends Call {
  readonly model: SefazDocumentModel;
  readonly accessKey: string;
  readonly protocol: string;
  readonly reason: string;
}

/** NFC-e only: cancel an online document whose sale was issued again in contingency (event 110112). */
export interface CancelBySubstitutionCall extends Call {
  readonly accessKey: string;
  readonly protocol: string;
  readonly reason: string;
  readonly substituteAccessKey: string;
}

/** The event 110300 "Vinculação Pagamento" (NT 2026.006 v1.00): one transaction linked to an authorised document. */
export interface LinkPaymentCall extends Call {
  readonly model: SefazDocumentModel;
  readonly accessKey: string;
  readonly protocol: string;
  /** `nSeqEvento`, 1–20. */
  readonly sequence: number;
  /**
   * The transactions the event links. Exactly ONE today: the event's schema
   * (`e110300_v1.00.xsd`) carries a single `gPgto`, so the service refuses any
   * other count as INVALID; the list is the NT group's own shape.
   */
  readonly payments: readonly LinkedTransaction[];
}

export interface LookupCall extends Call {
  readonly model: SefazDocumentModel;
  readonly accessKey: string;
}

export interface InutilizeCall extends Call {
  readonly model: SefazDocumentModel;
  readonly uf: string;
  readonly cnpj: string;
  readonly year: number;
  readonly series: number;
  readonly from: number;
  readonly to: number;
  readonly reason: string;
}

/**
 * An NFS-e call. The certificate is the one that signs the DPS and opens the
 * mTLS connection to the Sefin Nacional API: the provider's own A1, or its
 * representative's (Sefin then writes `emitRepres`, NT 009 v1.02 §2.18). An
 * NFS-e has no CSC: `signing.csc` is ignored.
 */
export interface NfseIssueCall extends Call {
  readonly dps: NfseDps;
}

/** By the 50-character key, or by the DPS id when the key is not known (an issue with no answer). */
export type NfseLookupCall = Call & ({ readonly accessKey: string; readonly dpsId?: never } | { readonly dpsId: string; readonly accessKey?: never });

export interface NfseCancelCall extends Call {
  readonly accessKey: string;
  readonly reasonCode: NfseCancelReason;
  readonly reason: string;
}

/**
 * The NFS-e of the Sistema Nacional NFS-e. Not SEFAZ: Sefin numbers the note
 * from the caller's DPS series and number, there is no contingency and no
 * issuing point, and a retried issue is settled by the DPS.
 */
export interface NfseIssuer {
  /** Build, sign and send one DPS. `AUTHORIZED`, with the NFS-e and its DANFSe. */
  issue(call: NfseIssueCall): Promise<IssuerOutcome<IssuedNfse>>;
  /** `AUTHORIZED`, `CANCELLED` or `NOT_FOUND`. */
  lookup(call: NfseLookupCall): Promise<IssuerOutcome<LookedUpNfse>>;
  /** The cancellation event 101101. */
  cancel(call: NfseCancelCall): Promise<IssuerOutcome<CancelledNfse>>;
}

export interface Issuer {
  /** Build, sign and transmit. `AUTHORIZED` or `DENIED`. */
  issue(call: IssueCall): Promise<IssuerOutcome<IssuedDocument>>;
  /** NFC-e only: build and sign offline (`tpEmis = 9`); nothing is sent. */
  signContingency(call: SignContingencyCall): Promise<IssuerOutcome<ContingencySignedDocument>>;
  /** Send an already signed XML (a contingency document). */
  transmit(call: TransmitCall): Promise<IssuerOutcome<IssuedDocument>>;
  cancel(call: CancelCall): Promise<IssuerOutcome<CancelledDocument>>;
  cancelBySubstitution(call: CancelBySubstitutionCall): Promise<IssuerOutcome<CancelledDocument>>;
  lookup(call: LookupCall): Promise<IssuerOutcome<LookedUpDocument>>;
  /**
   * The event 110300. Optional on the port so an issuer written before it
   * still satisfies the type; one that lacks it cannot link (the document
   * service answers `NOT_SUPPORTED`), and a host may read its presence as
   * "this issuer writes `gPgtoVinc`".
   */
  linkPayment?(call: LinkPaymentCall): Promise<IssuerOutcome<RegisteredPaymentLink>>;
  inutilize(call: InutilizeCall): Promise<IssuerOutcome<InutilizedRange>>;
  health(): Promise<SidecarHealth>;
  /**
   * The NFS-e (`/nfse/...`). Optional on the port, as `linkPayment` is, so an
   * issuer written before it still satisfies the type; the sidecar adapter
   * has it.
   */
  readonly nfse?: NfseIssuer;
}

/** The path segment of a model on the service's routes. */
export function modelPath(model: SefazDocumentModel): "nfe" | "nfce" {
  return model === "NFE" ? "nfe" : "nfce";
}
