/**
 * A holder that gave its block up (FUT-5084): the block is closed at the
 * number the holder used, found by its id. A series and a first number do not
 * name one block: after a change of CNPJ the new CNPJ's contingency series
 * counts from 1 again, so a repeated message could close the wrong one.
 */

import { FiscalDocumentError } from "./errors";
import { assertHolder } from "./contingency";
import { highestRecorded } from "./contingency-gaps";
import { blockStore, ownedBlock } from "./contingency-pass";
import type { Deps } from "./service-profile";
import type { ContingencyBlock, ContingencyBlockSource, ContingencyBlockState, ContingencyBlockStore } from "./ports";

type ReleaseInput = Parameters<ContingencyBlockSource["releaseBlock"]>[0];

function refused(why: string): FiscalDocumentError {
  return new FiscalDocumentError("TRANSITION_REFUSED", why);
}

/** Where the release closes the block: never below a number that carries a document. */
function closeAt(block: ContingencyBlockState, input: ReleaseInput): number {
  const { sequenceUsed } = input;
  if (!Number.isInteger(sequenceUsed) || sequenceUsed < block.from - 1 || sequenceUsed > block.to) {
    throw new FiscalDocumentError("INVALID_INPUT", `sequenceUsed must be from ${block.from - 1} to ${block.to}.`);
  }
  const highest = highestRecorded(block);
  return input.nothingToCome === true ? highest : Math.max(highest, sequenceUsed);
}

/** The highest number a CLOSED block counts as used. */
const usedOf = (block: ContingencyBlockState) => Math.max(highestRecorded(block), block.usedUpTo ?? block.from - 1);

/**
 * A block closed before at another number moves up while nothing in between was
 * voided, and down only when nothing is to come. Never down once a person
 * confirmed the holder gone: that would void numbers they left as unknown.
 */
function assertMovable(block: ContingencyBlockState, target: number, nothingToCome: boolean): void {
  const used = usedOf(block);
  if (target < used && !nothingToCome) throw refused(`the block from ${block.from} is closed at ${used}.`);
  if (target < used && block.lostConfirmedAt != null) throw refused(`the holder of the block from ${block.from} was confirmed gone.`);
  if (block.voided.some((range) => range.from <= target && range.to > used)) {
    throw refused(`numbers of the block from ${block.from} up to ${target} were voided at SEFAZ.`);
  }
}

/** The caller's own block: another holder's reads as none. */
async function heldBlock(store: ContingencyBlockStore, input: ReleaseInput): Promise<ContingencyBlockState> {
  const block = await ownedBlock(store, input);
  if (block.holder !== input.holder) throw new FiscalDocumentError("NOT_FOUND", `${input.holder} holds no block ${input.blockId}.`);
  return block;
}

const isReleasedAt = (block: ContingencyBlockState, target: number) =>
  block.fate === "CLOSED" && usedOf(block) === target && block.releasedAt != null;

/** What the release stores: a block closed before at this very number is only marked released. */
function closingOf(block: ContingencyBlockState, target: number) {
  if (block.fate !== "CLOSED") return { usedUpTo: target };
  return { usedUpTo: usedOf(block) === target ? block.usedUpTo : target, replaces: block.usedUpTo ?? block.from - 1 };
}

export async function releaseBlock(deps: Deps, input: ReleaseInput): Promise<ContingencyBlock> {
  const store = blockStore(deps.config.store);
  assertHolder(input.holder);
  const block = await heldBlock(store, input);
  const target = closeAt(block, input);
  if (isReleasedAt(block, target)) return block;
  if (block.fate === "ABANDONED") throw refused(`the block from ${block.from} is ABANDONED.`);
  if (block.fate === "CLOSED") assertMovable(block, target, input.nothingToCome === true);
  const at = deps.ctx.nowIso();
  const closing = closingOf(block, target);
  if (await store.closeContingencyBlock({ id: block.id, fate: "CLOSED", at, ...closing, released: true })) {
    return { ...block, fate: "CLOSED", usedUpTo: closing.usedUpTo, closedAt: block.closedAt ?? at, releasedAt: block.releasedAt ?? at };
  }
  // Another call moved the block first: the same release, repeated, is answered.
  const moved = await heldBlock(store, input);
  if (isReleasedAt(moved, target)) return moved;
  throw new FiscalDocumentError("CONFLICT", `the block from ${block.from} moved while it was released.`);
}
