/**
 * The wire contract of the fiscal service (`sidecar/` in this package): a
 * stateless HTTP door in front of sped-nfe. JSON in, JSON out.
 *
 * Stateless means every call carries what it needs: the signing certificate
 * (an A1 `.pfx` as base64 and its password) and, for an NFC-e, the CSC. The
 * service keeps nothing between calls, writes nothing to disk and never logs
 * any of the three.
 */

import type { SaleForDocument } from "../sale/types";

/** The path segment of a document model: `nfe` is model 55, `nfce` model 65. */
export type DocumentModelPath = "nfe" | "nfce";

/** The SEFAZ environment (`tpAmb` 2 and 1). */
export type SefazEnvironment = "homologacao" | "producao";

/** The A1 certificate, per call. */
export interface SigningCertificate {
  /** The `.pfx` (PKCS#12) bytes, base64. */
  readonly pfxBase64: string;
  readonly password: string;
}

/** The NFC-e's Código de Segurança do Contribuinte and its id. */
export interface Csc {
  readonly id: string;
  readonly token: string;
}

interface Authenticated {
  readonly environment: SefazEnvironment;
  readonly certificate: SigningCertificate;
}

/**
 * `POST /<model>/issue`: builds, signs and transmits. `csc` is required for
 * `nfce` and refused for `nfe`.
 */
export interface IssueRequest extends Authenticated {
  readonly csc: Csc | null;
  readonly document: SaleForDocument;
}

/** Why and since when the caixa issues offline (`dhCont`, `xJust`). */
export interface ContingencyEntry {
  /** ISO 8601 with the UTC offset. */
  readonly since: string;
  /** 15–256 characters. */
  readonly reason: string;
}

/** `POST /nfce/sign-contingency`: builds and signs with `tpEmis = 9`; does NOT transmit. */
export interface SignContingencyRequest extends IssueRequest {
  readonly contingency: ContingencyEntry;
}

/** `POST /<model>/transmit`: an already signed XML (from `/nfce/sign-contingency`, say). */
export interface TransmitRequest extends Authenticated {
  readonly signedXml: string;
}

/** `POST /<model>/cancel`: the UF and the issuer come from the access key. */
export interface CancelRequest extends Authenticated {
  readonly accessKey: string;
  /** The authorisation protocol (`nProt`). */
  readonly protocol: string;
  /** 15–255 characters. */
  readonly reason: string;
}

/**
 * `POST /nfce/cancel-substitution`: the NFC-e "cancelamento por substituição"
 * (event 110112) — an online NFC-e found authorised after its sale was issued
 * again in contingency, cancelled naming the substitute. Answers as `/cancel`.
 */
export interface CancelBySubstitutionRequest extends CancelRequest {
  /** The contingency document that replaced it (`chNFeRef`). */
  readonly substituteAccessKey: string;
}

/** `POST /<model>/link-payment`: the event 110300 for one transaction (NT 2026.006 v1.00). */
export interface LinkPaymentRequest extends Authenticated {
  readonly accessKey: string;
  /** The authorisation protocol (`nProt`). */
  readonly protocol: string;
  /** `nSeqEvento`, 1–20: this document's how-manieth 110300. */
  readonly sequence: number;
  /** Exactly one entry: the event's schema carries a single `gPgto`. */
  readonly payments: ReadonlyArray<{
    readonly transactionId: string;
    readonly meansCode: string;
    readonly pspCnpjBase: string;
    readonly receiverCnpj: string;
  }>;
}

/** `POST /<model>/lookup`. */
export interface LookupRequest extends Authenticated {
  readonly accessKey: string;
}

/** `POST /inutilize`: voids a range of unused numbers. */
export interface InutilizeRequest extends Authenticated {
  readonly model: DocumentModelPath;
  readonly uf: string;
  readonly cnpj: string;
  /** The year of the numbers, four digits. */
  readonly year: number;
  readonly series: number;
  readonly from: number;
  readonly to: number;
  /** 15–255 characters. */
  readonly reason: string;
}

/** What SEFAZ answered, as the service read it. */
export interface SefazAnswer {
  /** `cStat`. */
  readonly statusCode: string;
  /** `xMotivo`. */
  readonly statusReason: string;
  /** The SOAP body SEFAZ returned, verbatim. */
  readonly sefazReply: string;
}

/**
 * `/issue` and `/transmit`: SEFAZ's final answer on the document.
 *
 * - `AUTHORIZED` (100, 120, 150).
 * - `DENIED` (110, 301, 302, 303): a denial of use. The number is SPENT and
 *   the denial is kept like an authorisation (its `authorizedXml` carries the
 *   denial protocol); it is not a rejection, which leaves the number free.
 *
 * A retried call answers the same: SEFAZ's "already authorised" (204) and
 * "already denied" (205), and a request sent with no answer, are settled by
 * looking the key up, so a retry never turns an authorised document into an error.
 */
export interface IssuedDocument extends SefazAnswer {
  readonly status: "AUTHORIZED" | "DENIED";
  readonly accessKey: string;
  readonly protocol: string;
  /** `dhRecbto` of the protocol. */
  readonly authorizedAt: string;
  readonly signedXml: string;
  /** The `nfeProc`: the signed XML with its protocol (of authorisation or of denial), what is stored. */
  readonly authorizedXml: string;
}

/** `/nfce/sign-contingency`. */
export interface ContingencySignedDocument {
  readonly status: "SIGNED";
  readonly accessKey: string;
  /** Carries `tpEmis = 9` and the QR code; transmit it later through `/nfce/transmit`. */
  readonly signedXml: string;
}

/**
 * `/cancel`. A retried cancel (SEFAZ's 218 "already cancelled" or 573
 * "duplicate event", or a cancel sent with no answer) is settled by looking
 * the key up, and answers CANCELLED with what the lookup carries: the event's
 * protocol and XML when SEFAZ returns them, `null` when it does not.
 */
export interface CancelledDocument extends SefazAnswer {
  readonly status: "CANCELLED";
  readonly accessKey: string;
  /** The event's protocol. */
  readonly protocol: string | null;
  readonly registeredAt: string | null;
  /** The `procEventoNFe`. */
  readonly eventXml: string | null;
}

/**
 * `/link-payment`: the event registered. On 573 "Duplicidade de Evento" the
 * service looks the key up and answers the event SEFAZ already holds at that
 * `nSeqEvento`, with its own XML and the transaction it carries — which may be
 * another transaction than the one sent (`statusCode` "573" tells the two apart).
 */
export interface RegisteredPaymentLink extends SefazAnswer {
  readonly status: "REGISTERED";
  readonly accessKey: string;
  readonly protocol: string | null;
  readonly registeredAt: string | null;
  /** The `procEventoNFe`. */
  readonly eventXml: string | null;
  /** The `gPgto` SEFAZ registered at this `nSeqEvento`. */
  readonly transaction: {
    readonly transactionId: string;
    readonly meansCode: string;
    readonly pspCnpjBase: string;
    readonly receiverCnpj: string;
  };
}

/** `/lookup`: what SEFAZ knows of the key. `NOT_FOUND` is an answer, not an error. */
export interface LookedUpDocument extends SefazAnswer {
  readonly status: "AUTHORIZED" | "CANCELLED" | "DENIED" | "NOT_FOUND";
  readonly accessKey: string;
  readonly protocol: string | null;
}

/**
 * `/inutilize`. A retried inutilização (563, "a request for the same range
 * already exists") answers INUTILIZED too, with `protocol` and
 * `inutilizationXml` `null`: the range is void at SEFAZ, and SEFAZ offers no
 * query that would return the first protocol.
 */
export interface InutilizedRange extends SefazAnswer {
  readonly status: "INUTILIZED";
  readonly protocol: string | null;
  readonly registeredAt: string | null;
  /** The signed request with its reply (`procInutNFe`). */
  readonly inutilizationXml: string | null;
}

/**
 * How a failed call is classified — the issuer port's own classes:
 *
 * - `REJECTED`: SEFAZ refused the document or the event; `code` is its `cStat`.
 *   The number is NOT spent (a denial is not an error: it answers `DENIED`).
 * - `RETRYABLE`: try the same call again later. When `outcomeUnknown` is true
 *   the request went out and neither it nor the lookup that would settle it
 *   was answered: look the key up before sending it again.
 * - `CONTINGENCY`: SEFAZ is unavailable. For an NFC-e being issued, nothing
 *   reached SEFAZ (or the lookup after an unanswered request could not reach
 *   it): go offline through `/nfce/sign-contingency`. For an NF-e (model 55)
 *   the service has no offline path (no SVC, no EPEC): treat it as RETRYABLE.
 * - `AUTH`: the certificate is unreadable, the password wrong, the certificate
 *   expired, or SEFAZ refused it.
 * - `INVALID`: the request itself is malformed (the schema, a missing CSC, an
 *   XML the layout refuses, a document the layout version cannot express).
 *   Fix the input; never retry it as is.
 * - `INTERNAL`: a defect of the service, or a 4xx other than 403/408/429 from
 *   the verified SEFAZ host (a wrong web-service address). A retry would only repeat it.
 */
export type SidecarErrorClass = "REJECTED" | "RETRYABLE" | "CONTINGENCY" | "AUTH" | "INVALID" | "INTERNAL";

export const SIDECAR_ERROR_CLASSES: readonly SidecarErrorClass[] = [
  "REJECTED",
  "RETRYABLE",
  "CONTINGENCY",
  "AUTH",
  "INVALID",
  "INTERNAL",
];

/** The body of every non-2xx answer. */
export interface SidecarErrorBody {
  readonly error: {
    readonly class: SidecarErrorClass;
    /**
     * The SEFAZ `cStat` when SEFAZ answered (always for `REJECTED`); for
     * `INVALID`, a named code where one applies (`RETURN_ON_NFCE`: a return asked of an NFC-e, which has no
     * return purpose; `RETURN_NEEDS_REFERENCE`: a return quoting no
     * `referencedDocuments`); `null` otherwise.
     */
    readonly code: string | null;
    readonly message: string;
    /** Per-field problems of an `INVALID` request. */
    readonly details: readonly string[];
    /** When the call got as far as building and signing: keep it, the key is now spoken for. */
    readonly accessKey: string | null;
    readonly signedXml: string | null;
    readonly sefazReply: string | null;
    /** The request went out and its outcome is still unknown: look the key up before sending it again. */
    readonly outcomeUnknown: boolean;
  };
}

/** `GET /health`. */
export interface SidecarHealth {
  readonly status: "ok";
  /** The libraries the service runs, by name, with the version installed. */
  readonly libraries: Readonly<Record<string, string>>;
  /** The schema package the NF-e layout is validated against. */
  readonly nfeSchemas: string;
  /** Whether SEFAZ's server certificate is verified; `false` only with `FISCAL_SEFAZ_TLS_VERIFY=off`. */
  readonly sefazTlsVerify: boolean;
  /** The schema package the NFS-e DPS and events are validated against (absent from a service older than the NFS-e routes). */
  readonly nfseSchemas?: string;
  /** The NFS-e layout the DPS follows (the Nota Técnica). */
  readonly nfseLayout?: string;
  /** Whether the Sefin Nacional API's server certificate is verified. */
  readonly sefinTlsVerify?: boolean;
}

// ---------------------------------------------------------------------------
// NFS-e: the Sistema Nacional NFS-e, through the Sefin Nacional API
// (`/nfse/...`). Same environment, certificate and error body as the SEFAZ
// calls; no CSC, no contingency.
// ---------------------------------------------------------------------------

/** `opSimpNac` of the DPS: outside the Simples Nacional, a MEI, or an ME/EPP. */
export type NfseSimplesNacional = "NOT_OPTANT" | "MEI" | "ME_EPP";

/**
 * `regApTribSN` (an ME/EPP only): `ALL_IN_SIMPLES` the federal taxes and the
 * ISSQN by the Simples (1), `ISSQN_OUTSIDE` the ISSQN by the NFS-e (2),
 * `ALL_OUTSIDE` both outside the Simples (3).
 */
export type NfseSimplesApportionment = "ALL_IN_SIMPLES" | "ISSQN_OUTSIDE" | "ALL_OUTSIDE";

/** `regEspTrib`. */
export type NfseSpecialRegime =
  | "NONE"
  | "COOPERATIVE"
  | "ESTIMATE"
  | "MUNICIPAL_MICROENTERPRISE"
  | "NOTARY"
  | "SELF_EMPLOYED"
  | "PROFESSIONAL_SOCIETY"
  | "OTHER";

/** `tribISSQN`. */
export type NfseIssqnTaxation = "TAXABLE" | "IMMUNE" | "EXPORT" | "NOT_LEVIED";

/** The provider: the one whose NFS-e it is. Every key is sent, `null` where it may be absent. */
export interface NfseProvider {
  readonly cnpj: string;
  readonly municipalRegistration: string | null;
  /** The IBGE code of the municipality that issues it (`cLocEmi`). */
  readonly municipalityIbge: string;
  readonly phone: string | null;
  readonly email: string | null;
  readonly simplesNacional: NfseSimplesNacional;
  /** Only for `ME_EPP`; `null` otherwise. */
  readonly simplesApportionment: NfseSimplesApportionment | null;
  readonly specialRegime: NfseSpecialRegime;
}

export interface NfseAddress {
  readonly street: string;
  readonly number: string;
  readonly complement: string | null;
  readonly district: string;
  readonly municipalityIbge: string;
  /** Eight digits. */
  readonly postalCode: string;
}

/** The taker: exactly one of `cnpj` and `cpf`. */
export interface NfseTaker {
  readonly cnpj: string | null;
  readonly cpf: string | null;
  readonly name: string;
  readonly municipalRegistration: string | null;
  readonly address: NfseAddress | null;
  readonly phone: string | null;
  readonly email: string | null;
}

export interface NfseService {
  /** IBGE code of where the service was rendered (`cLocPrestacao`). */
  readonly placeIbge: string;
  /** `cTribNac`, six digits of the national service list. */
  readonly nationalTaxCode: string;
  readonly municipalTaxCode: string | null;
  /** `cNBS`, nine digits. */
  readonly nbsCode: string | null;
  readonly description: string;
}

/** The IBS/CBS group of NT 009 (`IBSCBS`). */
export interface NfseIbsCbs {
  /** `CST`, three digits. */
  readonly cst: string;
  /** `cClassTrib`, six digits. */
  readonly classCode: string;
  /** `cIndOp`, six digits. */
  readonly operationIndicator: string | null;
  /** `indFinal`: for the taker's own use. */
  readonly personalUse: boolean | null;
}

/**
 * The DPS (Declaração de Prestação de Serviço), NT 009 v1.02. Its series and
 * number are the caller's, drawn once and kept: Sefin settles a retried DPS
 * by them (E0014), so a retry answers the same NFS-e.
 */
export interface NfseDps {
  /** 1 to 89999. */
  readonly series: number;
  readonly number: number;
  /** ISO 8601 to the second, with its UTC offset. */
  readonly issuedAt: string;
  /** `YYYY-MM-DD`. */
  readonly competence: string;
  readonly provider: NfseProvider;
  readonly taker: NfseTaker;
  readonly service: NfseService;
  readonly valueCents: number;
  readonly issqn: {
    readonly taxation: NfseIssqnTaxation;
    readonly withheld: boolean;
    /** 0 to 9.99, or `null` when the municipality's rate applies. */
    readonly ratePercent: number | null;
  };
  /** The approximate tax rate under the Simples (`pTotTribSN`); `null` writes `indTotTrib` 0. */
  readonly approximateTaxPercent: number | null;
  readonly ibsCbs: NfseIbsCbs | null;
}

/** `POST /nfse/issue`. */
export interface NfseIssueRequest extends Authenticated {
  readonly dps: NfseDps;
}

/** `POST /nfse/lookup`: by the access key, or by the DPS id when the key is not known. */
export type NfseLookupRequest = Authenticated &
  ({ readonly accessKey: string; readonly dpsId?: never } | { readonly dpsId: string; readonly accessKey?: never });

/** `cMotivo` of the cancellation event 101101: 1, 2 and 9. */
export type NfseCancelReason = "ERROR" | "SERVICE_NOT_RENDERED" | "OTHER";

/** `POST /nfse/cancel`. */
export interface NfseCancelRequest extends Authenticated {
  /** The 50-character key. */
  readonly accessKey: string;
  readonly reasonCode: NfseCancelReason;
  /** 15 to 255 characters. */
  readonly reason: string;
}

/**
 * Who issued the NFS-e on the provider's behalf (`emitRepres`, NT 009 v1.02
 * §2.18), generated by Sefin: a legal representative, an establishment of
 * the same root CNPJ, or an attorney.
 */
export interface NfseRepresentative {
  readonly kind: "LEGAL_REPRESENTATIVE" | "ROOT_CNPJ" | "ATTORNEY" | "UNKNOWN";
  readonly cnpj: string | null;
  readonly cpf: string | null;
}

/** An authorized NFS-e, as Sefin holds it. */
interface NfseDocument {
  /** The 50-character key (NT 009 v1.02 §2.17: the DPS series and an alphanumeric code in it). */
  readonly accessKey: string;
  readonly number: string | null;
  readonly dpsId: string | null;
  /** `dhProc`. */
  readonly authorizedAt: string | null;
  readonly representative: NfseRepresentative | null;
  /** The NFS-e XML Sefin returned. */
  readonly authorizedXml: string;
  /** The DANFSe, one self-contained A4 HTML page rendered by the service. */
  readonly danfseHtml: string;
}

/** `/nfse/issue`. */
export interface IssuedNfse extends NfseDocument {
  readonly status: "AUTHORIZED";
  /** The signed DPS that was sent. */
  readonly signedXml: string;
  /** Sefin's warnings on an accepted DPS (`alertas`), `CODE: message`. */
  readonly alerts: readonly string[];
}

/** `/nfse/lookup`. `NOT_FOUND` is an answer, not an error. */
export type LookedUpNfse =
  | (NfseDocument & {
      readonly status: "AUTHORIZED" | "CANCELLED";
      readonly cancellation: { readonly eventXml: string; readonly registeredAt: string | null } | null;
    })
  | { readonly status: "NOT_FOUND"; readonly accessKey: string | null; readonly dpsId: string | null };

/** `/nfse/cancel`. */
export interface CancelledNfse {
  readonly status: "CANCELLED";
  readonly accessKey: string;
  readonly eventXml: string;
  readonly registeredAt: string | null;
}
