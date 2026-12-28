/**
 * The computer that held a block is gone for good (FUT-5084): a person of the
 * store says so, and the record of who and when is what lets the store's CNPJ
 * change go through. It accounts for no number: what the computer signed and
 * never handed in may still be on paper a buyer holds, so those numbers stay
 * unknown, flagged and never voided, and a note that turns up is still taken
 * while the store issues under the CNPJ that signed it.
 */

import { FiscalDocumentError } from "./errors";
import { accountFor } from "./contingency-gaps";
import { blockStore, ownedBlock } from "./contingency-pass";
import type { Deps } from "./service-profile";
import type { ContingencyBlock } from "./ports";

function assertPerson(confirmedBy: unknown): asserts confirmedBy is string {
  if (typeof confirmedBy !== "string" || confirmedBy.trim() === "" || confirmedBy.length > 200) {
    throw new FiscalDocumentError("INVALID_INPUT", "confirmedBy must be a non-empty id of at most 200 characters.");
  }
}

/**
 * Record that the holder of a block is gone for good: an ABANDONED block, or a
 * CLOSED one with numbers nobody handed in. `confirmedBy` is the host's opaque
 * id of the person; whether they may do it is the host's to check. Idempotent:
 * the first person and moment stay. `TRANSITION_REFUSED` for an OPEN block
 * (`abandonBlocks` first) and for a CLOSED one with nothing unknown, where
 * there is no loss to confirm. `CONFLICT` when a release moved the block meanwhile.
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
  if (block.fate === "OPEN") throw new FiscalDocumentError("TRANSITION_REFUSED", `the block from ${block.from} is OPEN.`);
  if (block.lostConfirmedAt != null) return block;
  if (block.fate === "CLOSED" && accountFor(block).unknown.length === 0) {
    throw new FiscalDocumentError("TRANSITION_REFUSED", `every number of the block from ${block.from} is known.`);
  }
  await store.confirmContingencyBlockLost({ id: block.id, by: input.confirmedBy, at: deps.ctx.nowIso(), usedUpTo: block.usedUpTo });
  // As stored: another person may have confirmed it first.
  const stored = await ownedBlock(store, input);
  if (stored.lostConfirmedAt != null) return stored;
  throw new FiscalDocumentError("CONFLICT", `the block from ${block.from} moved while its loss was confirmed.`);
}
