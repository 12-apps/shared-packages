/**
 * The neutral document shape: one sale, host-agnostic, as the fiscal service
 * (`sidecar/`) accepts it and as the issuer port maps a host's sale into it.
 *
 * Money is integer CENTS, rates integer BASIS POINTS (1 bp = 0.01%) — the
 * engine's conventions (`@12-apps/fiscal/engine`) — and quantities carry at
 * most four decimals. Every field is required; an absent value is `null`,
 * never a missing key, so a host cannot forget one silently. The exceptions
 * are the fields added after version 1 shipped — `operation` and
 * `referencedDocuments` (the return document, FUT-2238), a payment's
 * `linkedTransaction` (NT 2026.006, FUT-2239), a line's `netValueCents`
 * (NT 2026.008, FUT-4924), and the three of the Simples Nacional (NT 2026.005,
 * FUT-5039): the issuer's `ibsCbsRegime`, a line's `simplesActivity` and its
 * IBS/CBS group's `simples`. They are optional so that a document built before
 * them stays valid and yields the same XML, byte for byte, and `version`
 * stays 1 so that a service image older than a field still reads every
 * document that does not use it.
 *
 * The JSON schema the service validates against is
 * `@12-apps/fiscal/sidecar/schema/sale-for-document.schema.json`; a test keeps
 * it and these types in step. Whether the sale becomes an NF-e (model 55) or
 * an NFC-e (model 65) is the request path's choice, never this document's.
 */

/** The 27 federative units. */
export type Uf =
  | "AC" | "AL" | "AM" | "AP" | "BA" | "CE" | "DF" | "ES" | "GO" | "MA" | "MG" | "MS" | "MT" | "PA"
  | "PB" | "PE" | "PI" | "PR" | "RJ" | "RN" | "RO" | "RR" | "RS" | "SC" | "SE" | "SP" | "TO";

/** A postal address. `postalCode` is required on the issuer's. */
export interface Address {
  readonly street: string;
  readonly number: string;
  readonly complement: string | null;
  readonly district: string;
  /** The 7-digit IBGE municipality code. */
  readonly municipalityIbge: string;
  readonly municipalityName: string;
  readonly uf: Uf;
  /** CEP, 8 digits. */
  readonly postalCode: string | null;
  readonly phone: string | null;
}

/** The issuer's tax regime on the document (`CRT` 1, 2, 3, 4). */
export type IssuerTaxRegime = "SIMPLES" | "SIMPLES_EXCESS" | "NORMAL" | "MEI";

/**
 * `tpRegimeIBSCBS` 1, 2, 3, 4 (NT 2026.005 v1.01): how a Simples Nacional
 * issuer, or one whose option is still pending, settles the IBS/CBS.
 *
 * - `REGULAR`: CRT 1 or 2, opted for the regular IBS/CBS regime;
 * - `PENDING_SIMPLES`: CRT 3 with the option for CRT 1 pending, not the
 *   regular regime;
 * - `PENDING_SIMPLES_EXCESS`: the same, for CRT 2;
 * - `PENDING_SIMPLES_REGULAR`: CRT 3 with the option for the Simples pending,
 *   and the regular regime.
 */
export type IssuerIbsCbsRegime = "REGULAR" | "PENDING_SIMPLES" | "PENDING_SIMPLES_EXCESS" | "PENDING_SIMPLES_REGULAR";

export interface DocumentIssuer {
  /** 14 characters; the 2026 alphanumeric CNPJ is accepted. */
  readonly cnpj: string;
  /** IE digits, or `ISENTO`. */
  readonly stateRegistration: string;
  readonly legalName: string;
  readonly tradeName: string | null;
  readonly taxRegime: IssuerTaxRegime;
  /** `tpRegimeIBSCBS`. Absent or `null`: not written, as for every other issuer. */
  readonly ibsCbsRegime?: IssuerIbsCbsRegime | null;
  readonly address: Address & { readonly postalCode: string };
}

export type BuyerDocument =
  | { readonly kind: "CPF"; readonly number: string }
  | { readonly kind: "CNPJ"; readonly number: string }
  | { readonly kind: "FOREIGN"; readonly number: string };

/** `indIEDest` 1, 2, 9. */
export type StateRegistrationStatus = "CONTRIBUTOR" | "EXEMPT" | "NON_CONTRIBUTOR";

export interface DocumentBuyer {
  readonly document: BuyerDocument;
  readonly name: string | null;
  readonly stateRegistrationStatus: StateRegistrationStatus;
  readonly stateRegistration: string | null;
  readonly email: string | null;
  readonly address: Address | null;
}

/** The goods' origin (`orig`), 0–8. */
export type GoodsOrigin = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/** ICMS of a Simples Nacional issuer, without a credit. */
export interface IcmsSimples {
  readonly regime: "SIMPLES";
  readonly origin: GoodsOrigin;
  readonly csosn: "102" | "103" | "300" | "400" | "500";
}

/** ICMS of a Simples Nacional issuer that grants the buyer a credit (CSOSN 101). */
export interface IcmsSimplesWithCredit {
  readonly regime: "SIMPLES";
  readonly origin: GoodsOrigin;
  readonly csosn: "101";
  readonly creditRateBp: number;
  readonly creditCents: number;
}

/** ICMS fully taxed (CST 00). */
export interface IcmsTaxed {
  readonly regime: "NORMAL";
  readonly origin: GoodsOrigin;
  readonly cst: "00";
  readonly baseCents: number;
  readonly rateBp: number;
  readonly amountCents: number;
}

/** ICMS exempt, not taxed, suspended (40, 41, 50) or collected before by substitution (60). */
export interface IcmsUntaxed {
  readonly regime: "NORMAL";
  readonly origin: GoodsOrigin;
  readonly cst: "40" | "41" | "50" | "60";
}

export type LineIcms = IcmsSimples | IcmsSimplesWithCredit | IcmsTaxed | IcmsUntaxed;

/** The PIS and COFINS situation codes the layout accepts on an outgoing document. */
export type ContributionCst =
  | "01" | "02" | "04" | "05" | "06" | "07" | "08" | "09" | "49" | "50" | "51" | "52" | "53" | "54"
  | "55" | "56" | "60" | "61" | "62" | "63" | "64" | "65" | "66" | "67" | "70" | "71" | "72" | "73"
  | "74" | "75" | "98" | "99";

/**
 * PIS or COFINS. CST 01/02 write the base, the rate and the amount; 04–09
 * write none (send zeros); 49–99 write all three.
 */
export interface LineContribution {
  readonly cst: ContributionCst;
  readonly baseCents: number;
  readonly rateBp: number;
  readonly amountCents: number;
}

/**
 * The IBS/CBS figures of one line — what the engine's `LineTax` carries:
 * `vBC` and, per tax, the NOMINAL rate and the amount. `reductionBp` applies
 * to all three rates (`pRedAliq`; the effective rate is written beside it).
 */
export interface IbsCbsFigures {
  readonly baseCents: number;
  readonly reductionBp: number;
  readonly cbsRateBp: number;
  readonly cbsCents: number;
  readonly ibsUfRateBp: number;
  readonly ibsUfCents: number;
  readonly ibsMunRateBp: number;
  readonly ibsMunCents: number;
}

/** One tax of the Simples Nacional on a line: its effective rate and its amount. */
export interface SimplesTaxFigures {
  readonly rateBp: number;
  readonly cents: number;
}

/**
 * `gTribSN` (NT 2026.005 v1.01): the IBS and the CBS a Simples Nacional issuer
 * pays inside the Simples. The caller's figures, written as given: the NT
 * states no formula, rate source or rounding, and neither does this package.
 */
export interface LineSimplesIbsCbs {
  /** `gIBSSN`; `null` leaves it out (CRT 2, whose IBS is outside the Simples). */
  readonly ibs: SimplesTaxFigures | null;
  /** `gCBSSN`. */
  readonly cbs: SimplesTaxFigures;
}

/** `cAtivSN` (NT 2026.005 v1.01), the line's Simples Nacional activity code as the layout writes it. */
export type SimplesActivity = "01" | "02" | "03" | "04" | "90";

/** The IBS/CBS group of a line. `figures: null` writes the CST and class only (immunity, say). */
export interface LineIbsCbs {
  /** `CST` of the IBS/CBS, 3 digits. */
  readonly cst: string;
  /** `cClassTrib`, 6 digits. */
  readonly classCode: string;
  readonly figures: IbsCbsFigures | null;
  /**
   * `gTribSN`; the note's totals are the sum over the lines. Absent or `null`:
   * not written. Refused beside `figures` when the issuer is `SIMPLES` (CRT 1),
   * which settles the two taxes inside the Simples or outside it, never both.
   */
  readonly simples?: LineSimplesIbsCbs | null;
}

/** One item of the document. */
export interface SaleLine {
  /** The host's id; quoted back in a mapping error. */
  readonly id: string;
  /** `cProd`. */
  readonly code: string;
  /** GTIN/EAN, or `null` for "SEM GTIN". */
  readonly gtin: string | null;
  readonly description: string;
  readonly ncm: string;
  readonly cest: string | null;
  readonly cfop: string;
  /** `cAtivSN`, of a Simples Nacional issuer or one whose option is pending. Absent or `null`: not written. */
  readonly simplesActivity?: SimplesActivity | null;
  /** `uCom` and `uTrib`. */
  readonly unit: string;
  /** `qCom` and `qTrib`: positive, at most four decimals. */
  readonly quantity: number;
  /** `vProd`: every unit, BEFORE the line's discount. The unit value is derived. */
  readonly valueCents: number;
  /** `vDesc`. */
  readonly discountCents: number;
  /**
   * `vProdLiq` (NT 2026.008 v1.00): the line's value WITHOUT the IBS/CBS, in a
   * period whose IBS/CBS sit inside `vProd` (from 2027) — the engine's
   * `LineTax.netValueCents`, written as given, at most `valueCents`. The
   * service derives `vUnComLiq` (this over `quantity`, ten decimals) and
   * `vProdLiqTot` (the sum over the lines). Absent or `null`: neither is
   * written, as before 2027. Every line carries it or none does.
   */
  readonly netValueCents?: number | null;
  /** `vTotTrib` (the approximate tax of the transparency law), or `null`. */
  readonly approximateTaxCents: number | null;
  /** `infAdProd`. */
  readonly additionalInfo: string | null;
  readonly icms: LineIcms;
  readonly pis: LineContribution;
  readonly cofins: LineContribution;
  /** `null` writes no IBS/CBS group — a regime the engine answered `NONE` for. */
  readonly ibsCbs: LineIbsCbs | null;
}

/** `tPag`. */
export type PaymentMethod =
  | "CASH"
  | "CHECK"
  | "CREDIT_CARD"
  | "DEBIT_CARD"
  | "STORE_CREDIT"
  | "FOOD_VOUCHER"
  | "MEAL_VOUCHER"
  | "GIFT_VOUCHER"
  | "FUEL_VOUCHER"
  | "BANK_SLIP"
  | "BANK_DEPOSIT"
  | "PIX_DYNAMIC"
  | "TRANSFER"
  | "LOYALTY"
  | "PIX_STATIC"
  | "NO_PAYMENT"
  | "OTHER";

export interface CardDetails {
  /** `tpIntegra`: whether the payment went through an integrated terminal. */
  readonly integrated: boolean;
  readonly acquirerCnpj: string | null;
  /** `tBand`, 2 digits. */
  readonly brand: string | null;
  /** `cAut`. */
  readonly authorizationCode: string | null;
}

/**
 * `tpMeioPgto` (Informe Técnico 2026.001 v1.01): the means a linked payment
 * transaction moved by — 15 boleto, 17 Pix QR dinâmico, 18 TED, 20 Pix by key
 * or static QR, 23 Pix automático, 24 TEF. A card and cash have none.
 */
export const PAYMENT_LINK_MEANS = ["15", "17", "18", "20", "23", "24"] as const;
export type PaymentLinkMeans = (typeof PAYMENT_LINK_MEANS)[number];

/**
 * `gPgtoVinc/gPgto` (NT 2026.006 v1.00): a payment transaction started before
 * the document — a Pix QR raised, a boleto generated — linked by its id, so the
 * split payment can find the document. The event 110300 links one after the fact.
 */
export interface LinkedTransaction {
  /** `idTransacao`, 2–35 characters: the Pix txid, the boleto's or the transfer's id. */
  readonly transactionId: string;
  readonly meansCode: PaymentLinkMeans;
  /** `CNPJBasePSP`: the 8-character CNPJ base of the receiver's payment institution. */
  readonly pspCnpjBase: string;
  /** `CNPJReceb`: who receives the money (the issuer, or a platform receiving for it). */
  readonly receiverCnpj: string;
}

export interface SalePayment {
  readonly method: PaymentMethod;
  readonly amountCents: number;
  /** Required by the layout for a card and for a Pix; `null` otherwise. */
  readonly card: CardDetails | null;
  /** `xPag`: required when `method` is `OTHER`. */
  readonly description: string | null;
  /**
   * The transaction this payment was started as, written in `gPgtoVinc` with
   * `nPag` = its position. Absent or `null`: no link. The host decides whether
   * the environment accepts the group (optional in the layout; its production
   * activation is the fisco's).
   */
  readonly linkedTransaction?: LinkedTransaction | null;
}

/** `finNFe` 1–4. */
export type DocumentPurpose = "NORMAL" | "COMPLEMENTARY" | "ADJUSTMENT" | "RETURN";
/**
 * `tpNF`: `OUT` (1) a sale or any outgoing document; `IN` (0) an entry, such as
 * a buyer's goods coming back. An NFC-e is always `OUT`.
 */
export type DocumentOperation = "OUT" | "IN";
/** `NFref/refNFe`: an earlier NF-e or NFC-e this document refers to. */
export interface ReferencedDocument {
  /** The 44-character access key (`isValidAccessKey` in `@12-apps/fiscal/documents`). */
  readonly accessKey: string;
}
/** `idDest` 1–3. */
export type OperationDestination = "INTERNAL" | "INTERSTATE" | "FOREIGN";
/** `indPres` 1, 2, 3, 4, 5, 9. */
export type BuyerPresence =
  | "IN_PERSON"
  | "INTERNET"
  | "TELEPHONE"
  | "HOME_DELIVERY"
  | "IN_PERSON_OFF_PREMISES"
  | "OTHER";
/** `modFrete` 0, 1, 2, 3, 4, 9. */
export type FreightMode =
  | "BY_ISSUER"
  | "BY_RECIPIENT"
  | "BY_THIRD_PARTY"
  | "OWN_BY_ISSUER"
  | "OWN_BY_RECIPIENT"
  | "NONE";

/** `infIntermed`: the third-party platform the sale went through. */
export interface SaleIntermediary {
  readonly cnpj: string;
  /** `idCadIntTran`: the seller's id on that platform. */
  readonly userId: string;
}

/** `infRespTec`: the software house responsible for the issuing system. */
export interface TechnicalResponsible {
  readonly cnpj: string;
  readonly contactName: string;
  readonly email: string;
  readonly phone: string;
}

/** One sale, ready to become an NF-e or an NFC-e. */
export interface SaleForDocument {
  readonly version: 1;
  /** `serie`, 0–999. */
  readonly series: number;
  /** `nNF`, 1–999999999. The package's counter owns it. */
  readonly number: number;
  /**
   * `cNF`: the 8-digit code inside the access key. The caller draws it ONCE and
   * keeps it with the document, so a retried call yields the same key.
   */
  readonly keyCode: string;
  /** `dhEmi`: ISO 8601 with the UTC offset, `2026-11-20T12:30:00-03:00`. */
  readonly issuedAt: string;
  /** `natOp`. */
  readonly operationNature: string;
  readonly purpose: DocumentPurpose;
  /**
   * `tpNF`. Absent is `OUT`. A buyer's return is an NF-e (model 55) with
   * `purpose: "RETURN"` and `operation: "IN"`; an NFC-e has neither.
   */
  readonly operation?: DocumentOperation;
  /**
   * `NFref`, at most 500, in order. Absent is none. A `RETURN` quotes the
   * document it returns here, or it is refused (`RETURN_NEEDS_REFERENCE`); an
   * NFC-e quotes none (SEFAZ 708). For a buyer's return the host sets CFOP
   * 1202 (within the state) or 2202 (between states) on every line, and a
   * single `NO_PAYMENT` payment; the package checks neither.
   */
  readonly referencedDocuments?: readonly ReferencedDocument[];
  readonly destination: OperationDestination;
  readonly presence: BuyerPresence;
  /** `indFinal`. */
  readonly finalConsumer: boolean;
  readonly intermediary: SaleIntermediary | null;
  readonly issuer: DocumentIssuer;
  /** `null` on an NFC-e with no identified buyer. */
  readonly buyer: DocumentBuyer | null;
  /** 1–990 items. */
  readonly lines: readonly SaleLine[];
  readonly freight: FreightMode;
  /** 1–100 payments. */
  readonly payments: readonly SalePayment[];
  /** `vTroco`. */
  readonly changeCents: number;
  readonly additionalInfo: {
    /** `infCpl`. */
    readonly forTaxpayer: string | null;
    /** `infAdFisco`. */
    readonly forTaxAuthority: string | null;
  };
  readonly technicalResponsible: TechnicalResponsible | null;
}
