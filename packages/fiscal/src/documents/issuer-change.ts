/**
 * What a change of the store's CNPJ must wait for (FUT-5084) — pure, from the
 * documents and blocks the old CNPJ still has. SEFAZ numbers by CNPJ, and only
 * that CNPJ's certificate signs for its numbers: anything still owed when the
 * profile moves on could never be sent or voided again. So the change is
 * refused while any number is owed, and the refusal names every one of them.
 */

import { accountFor, rangesOf } from "./contingency-gaps";
import { FiscalDocumentError, ISSUER_PENDING_KINDS, type IssuerPendingKind, type IssuerPendingNumbers } from "./errors";
import type { ContingencyBlockState, NumberRange } from "./ports";
import { type FiscalDocument, OWED_VOIDS } from "./types";

/** What the rule reads of a document. */
export type IssuerDocument = Pick<
  FiscalDocument,
  "status" | "numberVoid" | "environment" | "model" | "series" | "number" | "issuingPointId"
>;

/**
 * What a document still owes under its CNPJ; `null` when nothing. An offline
 * note SEFAZ rejected owes nothing (FUT-9146): it stays `REJECTED` with its
 * number, never voided, and does not hold the change.
 */
function owedBy(document: IssuerDocument): IssuerPendingKind | null {
  if (document.numberVoid !== null) return OWED_VOIDS.includes(document.numberVoid) ? "NUMBER_TO_VOID" : null;
  if (document.status === "PENDING" || document.status === "SUBMITTED") return "NOTE_IN_FLIGHT";
  return document.status === "CONTINGENCY" ? "OFFLINE_NOTE_NOT_SENT" : null;
}

/**
 * Whether a step makes a document owe again what it did not: a rejected
 * offline note signed again is to be sent again (FUT-9146). Such a write holds
 * the CNPJ like a new number does, so a change either sees the debt or wins
 * and refuses the write.
 */
export function takesOnDebt(previous: IssuerDocument, next: IssuerDocument): boolean {
  return owedBy(previous) === null && owedBy(next) !== null;
}

function pendingDocuments(documents: readonly IssuerDocument[]): IssuerPendingNumbers[] {
  const groups = new Map<string, { readonly of: Omit<IssuerPendingNumbers, "from" | "to">; readonly numbers: number[] }>();
  for (const document of documents) {
    const kind = owedBy(document);
    if (kind === null) continue;
    const { environment, model, series, issuingPointId } = document;
    const key = [ISSUER_PENDING_KINDS.indexOf(kind), environment, model, String(series).padStart(3, "0"), issuingPointId].join("|");
    const group = groups.get(key) ?? { of: { kind, environment, model, series, issuingPointId, blockId: null, holder: null }, numbers: [] };
    group.numbers.push(document.number);
    groups.set(key, group);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([, { of, numbers }]) => rangesOf(numbers).map((range) => ({ ...of, ...range })));
}

function inBlock(block: ContingencyBlockState, kind: IssuerPendingKind, range: NumberRange): IssuerPendingNumbers {
  const { environment, model, series, issuingPointId, id, holder } = block;
  return { kind, environment, model, series, issuingPointId, blockId: id, holder, from: range.from, to: range.to };
}

/**
 * THE rule for the numbers of a block nobody can account for, whether it was
 * ABANDONED or CLOSED by its register: they refuse the change until a person
 * confirms that the register is gone for good (`confirmBlockLost`). Everything
 * that decides it is here. The block's known gaps are not in it: they are
 * voided first, confirmed or not.
 */
function unknownNumbers(block: ContingencyBlockState, unknown: readonly NumberRange[]): IssuerPendingNumbers[] {
  if (block.lostConfirmedAt != null) return [];
  const kind = block.fate === "ABANDONED" ? "UNKNOWN_NUMBERS" : "OFFLINE_NOTE_NOT_SENT";
  return unknown.map((range) => inBlock(block, kind, range));
}

function pendingBlock(block: ContingencyBlockState): IssuerPendingNumbers[] {
  const { known, unknown } = accountFor(block);
  const toVoid = known.map((range) => inBlock(block, "NUMBER_TO_VOID", range));
  if (block.fate === "OPEN") return [inBlock(block, "BLOCK_OPEN", block), ...toVoid];
  return [...unknownNumbers(block, unknown), ...toVoid];
}

/** Everything the old CNPJ still owes: its documents by kind and series, then its blocks. Empty: the change may go through. */
export function pendingUnder(input: { readonly documents: readonly IssuerDocument[]; readonly blocks: readonly ContingencyBlockState[] }): IssuerPendingNumbers[] {
  return [...pendingDocuments(input.documents), ...input.blocks.flatMap(pendingBlock)];
}

/** Refuse the change while anything is owed. */
export function assertNothingPending(pending: readonly IssuerPendingNumbers[]): void {
  if (pending.length === 0) return;
  const named = pending.map((item) => `${item.kind} ${item.model} series ${item.series} ${item.from}-${item.to} (${item.environment})`);
  throw new FiscalDocumentError("ISSUER_CHANGE_PENDING", `the current CNPJ still owes: ${named.join("; ")}.`, pending);
}

/** The write was made for a CNPJ that is no longer the owner's. */
export function issuerChanged(ownerId: string): FiscalDocumentError {
  return new FiscalDocumentError("ISSUER_CHANGED", `owner ${ownerId} no longer issues under the CNPJ this was made for.`);
}

/** The stored CNPJ is not the one the caller read before it decided what to save. */
export function profileMoved(ownerId: string): FiscalDocumentError {
  return new FiscalDocumentError("CONFLICT", `owner ${ownerId}'s CNPJ moved while its profile was being saved.`);
}

export function seriesTaken(series: number): FiscalDocumentError {
  return new FiscalDocumentError("SERIES_TAKEN", `series ${series} of the new CNPJ already belongs to another issuing point.`);
}
