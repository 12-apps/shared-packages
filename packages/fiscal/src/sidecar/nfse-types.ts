/**
 * The NFS-e half of the fiscal service's wire contract: the Sistema Nacional
 * NFS-e, through the Sefin Nacional API (`/nfse/...`). Same environment,
 * certificate and error body as the SEFAZ calls (`./types`); no CSC, no
 * contingency.
 */

import type { SefazEnvironment, SigningCertificate } from "./types";

interface NfseAuthenticated {
  readonly environment: SefazEnvironment;
  readonly certificate: SigningCertificate;
}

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
 * by them (E0014), so a retry answers the same NFS-e. A retry resends the
 * IDENTICAL `dps`, `issuedAt` included: the service compares the digest of
 * the DPS Sefin holds, which covers every field, and a recomputed `issuedAt`
 * is answered `REJECTED` as a different DPS.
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
export interface NfseIssueRequest extends NfseAuthenticated {
  readonly dps: NfseDps;
}

/** `POST /nfse/lookup`: by the access key, or by the DPS id when the key is not known. */
export type NfseLookupRequest = NfseAuthenticated &
  ({ readonly accessKey: string; readonly dpsId?: never } | { readonly dpsId: string; readonly accessKey?: never });

/** `cMotivo` of the cancellation event 101101: 1, 2 and 9. */
export type NfseCancelReason = "ERROR" | "SERVICE_NOT_RENDERED" | "OTHER";

/** `POST /nfse/cancel`. */
export interface NfseCancelRequest extends NfseAuthenticated {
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
