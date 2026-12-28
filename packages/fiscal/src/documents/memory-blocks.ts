/**
 * The memory store's contingency blocks (FUT-4717): the same promises as the
 * SQL store's — a block advances the series' counter and is recorded
 * together, a signed note and its event are inserted together, a key or a
 * number recorded twice is a `CONFLICT`, and a subject keeps one live
 * document.
 */

import { FiscalDocumentError } from "./errors";
import type { ContingencyBlock, ContingencyBlockState, ContingencyBlockStore, NumberRange, NumberRequest } from "./ports";
import { assertIssuer } from "./memory-issuer";
import type { EmitterProfile } from "./profile";
import { type FiscalDocument, type FiscalDocumentEvent, isLive } from "./types";

const MAX_NUMBER = 999_999_999;

interface MemoryBlockState {
  readonly counters: Map<string, number>;
  readonly seriesOwner: Map<string, string>;
  readonly documents: Map<string, FiscalDocument>;
  readonly events: FiscalDocumentEvent[];
  readonly profiles: Map<string, EmitterProfile>;
  readonly counterKey: (request: Pick<NumberRequest, "issuerCnpj" | "environment" | "model" | "series">) => string;
}

interface Void extends NumberRange {
  readonly blockId: string;
}

function sameSeries(a: Pick<FiscalDocument, "issuerCnpj" | "environment" | "model" | "series">, b: typeof a): boolean {
  return a.issuerCnpj === b.issuerCnpj && a.environment === b.environment && a.model === b.model && a.series === b.series;
}

function stateOf(block: ContingencyBlock, documents: Iterable<FiscalDocument>, voids: readonly Void[]): ContingencyBlockState {
  const documented = [...documents]
    .filter((d) => sameSeries(d, block) && d.number >= block.from && d.number <= block.to)
    .map((d) => d.number)
    .sort((a, b) => a - b);
  const voided = voids.filter((v) => v.blockId === block.id).map(({ from, to }) => ({ from, to }));
  return { ...block, documented, voided };
}

/** Whether `block` sorts after `cursor` in the `(reservedAt, id)` keyset order. */
function after(block: Pick<ContingencyBlock, "reservedAt" | "id">, cursor: Pick<ContingencyBlock, "reservedAt" | "id">): boolean {
  return block.reservedAt > cursor.reservedAt || (block.reservedAt === cursor.reservedAt && block.id > cursor.id);
}

/** An OPEN block closes; a CLOSED one moves from the number it `replaces`, and once settled it keeps that number. */
function isMovable(block: ContingencyBlock, usedUpTo: number | null, replaces: number | undefined, voids: readonly Void[]): boolean {
  if (replaces === undefined) return block.fate === "OPEN";
  if (usedUpTo !== null && voids.some((v) => v.blockId === block.id && v.from <= usedUpTo && v.to > replaces)) return false;
  if (block.lostConfirmedAt != null && (usedUpTo ?? 0) < replaces) return false;
  return block.fate === "CLOSED" && block.usedUpTo === replaces && (block.settledAt === null || usedUpTo === replaces);
}

function insertSigned(state: MemoryBlockState, document: FiscalDocument, event: FiscalDocumentEvent): FiscalDocument {
  assertIssuer(state.profiles, document.ownerId, document.issuerCnpj);
  const all = [...state.documents.values()];
  if (all.some((other) => other.accessKey === document.accessKey || (sameSeries(other, document) && other.number === document.number))) {
    throw new FiscalDocumentError("CONFLICT", `key ${document.accessKey ?? ""} or number ${document.number} is recorded already.`);
  }
  const live = all.some((o) => o.ownerId === document.ownerId && o.subjectId === document.subjectId && o.model === document.model && isLive(o));
  if (live) throw new FiscalDocumentError("SUBJECT_HAS_DOCUMENT", `subject ${document.subjectId} already has a live ${document.model}.`);
  state.documents.set(document.id, document);
  state.events.push(event);
  return document;
}

export function memoryBlockMethods(state: MemoryBlockState): {
  readonly methods: ContingencyBlockStore;
  readonly blocks: Map<string, ContingencyBlock>;
  readonly blockState: (block: ContingencyBlock) => ContingencyBlockState;
} {
  const blocks = new Map<string, ContingencyBlock>();
  const voids: Void[] = [];
  const update = (id: string, patch: Partial<ContingencyBlock>) => {
    const block = blocks.get(id);
    if (block !== undefined) blocks.set(id, { ...block, ...patch });
  };
  const blockState = (block: ContingencyBlock) => stateOf(block, state.documents.values(), voids);
  const methods: ContingencyBlockStore = {
    async reserveContingencyBlock({ request, size, id, holder, at }) {
      assertIssuer(state.profiles, request.ownerId, request.issuerCnpj);
      const key = state.counterKey(request);
      const first = state.counters.get(key);
      if (first === undefined || state.seriesOwner.get(key) !== request.issuingPointId) {
        throw new FiscalDocumentError("NOT_FOUND", `no counter for series ${request.series} on issuing point ${request.issuingPointId}.`);
      }
      if (first + size - 1 > MAX_NUMBER) throw new FiscalDocumentError("SERIES_EXHAUSTED", `series ${request.series} has no ${size} numbers left.`);
      state.counters.set(key, first + size);
      const block: ContingencyBlock = {
        id, ownerId: request.ownerId, issuingPointId: request.issuingPointId, issuerCnpj: request.issuerCnpj,
        environment: request.environment, model: "NFCE", series: request.series, from: first, to: first + size - 1, holder,
        fate: "OPEN", usedUpTo: null, reservedAt: at, closedAt: null, settledAt: null, releasedAt: null, lostConfirmedBy: null, lostConfirmedAt: null,
      };
      blocks.set(id, block);
      return block;
    },
    async findContingencyBlock(input) {
      const found = [...blocks.values()].find(
        (b) => sameSeries(b, { ...input, model: "NFCE" }) && input.number >= b.from && input.number <= b.to,
      );
      return found === undefined || found.ownerId !== input.ownerId ? null : blockState(found);
    },
    async listContingencyBlocks(input) {
      return [...blocks.values()]
        .filter((b) => input.ownerId === undefined || b.ownerId === input.ownerId)
        .filter((b) => input.blockId === undefined || b.id === input.blockId)
        .filter((b) => input.holder === undefined || b.holder === input.holder)
        .filter((b) => input.fates === undefined || input.fates.includes(b.fate))
        .filter((b) => input.reservedBefore === undefined || b.reservedAt < input.reservedBefore)
        .filter((b) => !input.unsettledOnly || b.settledAt === null)
        .filter((b) => !input.releasedOnly || b.releasedAt != null)
        .filter((b) => input.after === undefined || after(b, input.after))
        .sort((a, b) => (after(a, b) ? 1 : after(b, a) ? -1 : 0))
        .slice(0, input.limit)
        .map(blockState);
    },
    async closeContingencyBlock({ id, fate, usedUpTo, at, replaces, released }) {
      const block = blocks.get(id);
      if (block === undefined || !isMovable(block, usedUpTo, replaces, voids)) return false;
      const releasedAt = block.releasedAt ?? (released === true ? at : null);
      update(id, { fate, usedUpTo, closedAt: block.closedAt ?? at, releasedAt });
      return true;
    },
    async confirmContingencyBlockLost({ id, by, at, usedUpTo }) {
      const block = blocks.get(id);
      if (block === undefined || block.fate === "OPEN" || block.usedUpTo !== usedUpTo || block.lostConfirmedAt != null) return false;
      update(id, { lostConfirmedBy: by, lostConfirmedAt: at });
      return true;
    },
    async settleContingencyBlock({ id, at }) {
      update(id, { settledAt: at });
    },
    async recordContingencyVoid({ blockId, range }) {
      if (voids.some((v) => v.blockId === blockId && v.from === range.from)) return false;
      voids.push({ blockId, ...range });
      return true;
    },
    async getDocumentByAccessKey(ownerId, accessKey) {
      return [...state.documents.values()].find((d) => d.ownerId === ownerId && d.accessKey === accessKey) ?? null;
    },
    recordSignedDocument: async (document, event) => insertSigned(state, document, event),
  };
  return { methods, blocks, blockState };
}
