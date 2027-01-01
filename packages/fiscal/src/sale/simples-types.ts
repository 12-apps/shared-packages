/** The Simples Nacional's part of the sale contract (NT 2026.005 v1.01, FUT-5039). Every field is optional. */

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
