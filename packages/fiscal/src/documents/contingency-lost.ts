/**
 * The computer that held a block is gone for good (FUT-5084): a person of the
 * store says so, and the record of who and when is what lets the store's CNPJ
 * change go through. It accounts for no number: what the computer signed and
 * never handed in may still be on paper a buyer holds, so those numbers stay
 * unknown, flagged and never voided, and a note that turns up is still taken
 * while the store issues under the CNPJ that signed it.
 */

import { FiscalDocumentError } from "./errors";
import { blockStore, ownedBlock } from "./contingency-pass";
import type { Deps } from "./service-profile";
import type { ContingencyBlock } from "./ports";

function assertPerson(confirmedBy: unknown): asserts confirmedBy is string {
  if (typeof confirmedBy !== "string" || confirmedBy.trim() === "" || confirmedBy.length > 200) {
    throw new FiscalDocumentError("INVALID_INPUT", "confirmedBy must be a non-empty id of at most 200 characters.");
  }
}

/**
 * Record that the holder of an ABANDONED block is gone for good. `confirmedBy`
 * is the host's opaque id of the person; whether they may do it is the host's
 * to check. Idempotent: the first person and moment stay. `TRANSITION_REFUSED`
 * for a block not ABANDONED (`abandonBlocks` first).
 */
export async function confirmBlockLost(
  deps: Deps,
  input: { readonly ownerId: string; readonly blockId: string; readonly confirmedBy: string },
): Promise<ContingencyBlock> {
  const store = blockStore(deps.config.store);
  assertPerson(input.confirmedBy);
  if (store.confirmContingencyBlockLost === undefined) {
    throw new FiscalDocumentError("NOT_SUPPORTED", "this FiscalStore does not record that a block's holder is gone.");
  }
  const block = await ownedBlock(store, input);
  if (block.fate !== "ABANDONED") throw new FiscalDocumentError("TRANSITION_REFUSED", `the block from ${block.from} is ${block.fate}.`);
  if (block.lostConfirmedAt != null) return block;
  await store.confirmContingencyBlockLost({ id: block.id, by: input.confirmedBy, at: deps.ctx.nowIso() });
  // As stored: another person may have confirmed it first.
  return ownedBlock(store, input);
}
