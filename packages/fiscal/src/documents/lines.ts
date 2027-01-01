/**
 * The document mapping's tax half: the engine's breakdown (`computeTax`)
 * onto the `SaleForDocument` lines a host's `SaleSource` answers. The engine
 * decides; this writes what it decided:
 *
 * - one document line per breakdown line, in the breakdown's order — so an
 *   exclusion the engine segregated (the service charge passed to the staff
 *   at most 15% of the food and drink, class 410019; a platform's retained
 *   intermediation, 410020) IS its own item, with its class and no tax
 *   (RCBS art. 399 §2), and a service charge the engine did not exclude is a
 *   taxed item under the class the host passed;
 * - the IBS/CBS group from the line's figures (`vBC`, the nominal rates, the
 *   reduction, the amounts), or no group at all where the engine answered
 *   `NONE` (MEI, não contribuinte);
 * - the net value (`vProdLiq`, NT 2026.008) where the period puts the tax
 *   inside the price (from 2027), and no key at all where it does not, so a
 *   2026 document is the one it was before the field existed;
 * - a pure Simples Nacional seller's line names its CST and cClassTrib alone,
 *   with no figures and no net value, and has no group at all while the
 *   period does not apply to it (every date before 1 March 2027);
 * - the Simples figures (`gTribSN`, NT 2026.005) only as the host gives them
 *   per line: nothing here works them out, and a line whose IBS/CBS group is
 *   absent has nowhere to carry them, so it is refused.
 *
 * What the engine does not know — the product code, NCM, CFOP, unit, the
 * ICMS, PIS and COFINS — arrives per line id from the host. A breakdown line
 * with no details is refused, never invented.
 */

import type { LineTax, TaxBreakdown } from "../engine/types";
import type { LineSimplesIbsCbs } from "../sale/simples-types";
import type { LineIbsCbs, SaleLine } from "../sale/types";
import { FiscalDocumentError } from "./errors";

/** Everything a document line needs that the breakdown does not carry. */
export type LineDetails = Omit<SaleLine, "id" | "quantity" | "valueCents" | "netValueCents" | "ibsCbs"> & {
  /** The line's `ibsCbs.simples` (`gTribSN`), the host's figures. Absent or `null`: not written. */
  readonly simplesIbsCbs?: LineSimplesIbsCbs | null;
};

const SEGREGATED = new Set<LineTax["source"]>(["GORJETA_EXCLUDED", "INTERMEDIATION_EXCLUDED"]);

/**
 * A pure Simples Nacional seller (not one that opted for the regular IBS/CBS,
 * which has the same CRT): its note names each line's CST and cClassTrib and
 * never the regular regime's figures, nor a value without the tax, which it
 * does not owe line by line (NT 2026.005 v1.01 section 2.3, FUT-9043).
 */
const isPureSimples = (breakdown: TaxBreakdown): boolean => breakdown.regime === "SIMPLES";

/** A pure Simples breakdown, all zeros outside a tax-inside-price period: its figures are not applied yet. */
const isUnappliedSimples = (breakdown: TaxBreakdown): boolean =>
  isPureSimples(breakdown) && !breakdown.taxInsidePrice && breakdown.lines.every((line) => line.taxCents === 0);

function ibsCbsOf(line: LineTax, breakdown: TaxBreakdown): LineIbsCbs | null {
  if (breakdown.treatment === "NONE" || isUnappliedSimples(breakdown)) return null;
  const code = { cst: line.taxClass.cstIbsCbs, classCode: line.taxClass.cClassTrib };
  if (isPureSimples(breakdown) || SEGREGATED.has(line.source)) return { ...code, figures: null };
  return {
    ...code,
    figures: {
      baseCents: line.taxBaseCents,
      reductionBp: line.reductionBp,
      cbsRateBp: line.cbsRateBp,
      cbsCents: line.cbsCents,
      ibsUfRateBp: line.ibsUfRateBp,
      ibsUfCents: line.ibsUfCents,
      ibsMunRateBp: line.ibsMunRateBp,
      ibsMunCents: line.ibsMunCents,
    },
  };
}

/** The group with the host's Simples figures on it; the same group when it gave none. */
function withSimples(group: LineIbsCbs | null, simples: LineSimplesIbsCbs | null, lineId: string): LineIbsCbs | null {
  if (simples === null) return group;
  if (group === null) {
    throw new FiscalDocumentError("INVALID_INPUT", `line ${lineId} has Simples IBS/CBS figures and no IBS/CBS group to carry them.`);
  }
  return { ...group, simples };
}

export function documentLines(breakdown: TaxBreakdown, details: Readonly<Record<string, LineDetails>>): SaleLine[] {
  const pureSimples = isPureSimples(breakdown);
  return breakdown.lines.map((line) => {
    const detail = details[line.lineId];
    if (detail === undefined) {
      throw new FiscalDocumentError("INVALID_INPUT", `breakdown line ${line.lineId} has no document details.`);
    }
    const { simplesIbsCbs = null, ...written } = detail;
    return {
      ...written,
      id: line.lineId,
      quantity: line.quantity,
      valueCents: line.valueCents,
      ...(pureSimples || line.netValueCents === null ? {} : { netValueCents: line.netValueCents }),
      ibsCbs: withSimples(ibsCbsOf(line, breakdown), simplesIbsCbs, line.lineId),
    };
  });
}
