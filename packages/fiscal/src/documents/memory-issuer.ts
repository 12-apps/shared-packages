/**
 * The memory store's half of a store's CNPJ (FUT-5084): the same promises as
 * `./sql-issuer`. Each function decides and writes with no `await` between, so
 * nothing is numbered in the middle of a change.
 */

import { FiscalDocumentError } from "./errors";
import { assertNothingPending, issuerChanged, pendingUnder, profileMoved, seriesTaken } from "./issuer-change";
import { type ContingencyBlock, type ContingencyBlockState, type IssuerCounter, type IssuerCounterStore, type NumberRequest, pointSeries } from "./ports";
import type { EmitterProfile, IssuingPoint } from "./profile";
import type { FiscalDocument } from "./types";

type SeriesKey = Pick<NumberRequest, "issuerCnpj" | "environment" | "model" | "series">;

interface MemoryIssuerState {
  readonly profiles: Map<string, EmitterProfile>;
  readonly points: Map<string, IssuingPoint>;
  readonly counters: Map<string, number>;
  readonly seriesOwner: Map<string, string>;
  readonly documents: Map<string, FiscalDocument>;
  readonly blocks: Map<string, ContingencyBlock>;
  readonly blockState: (block: ContingencyBlock) => ContingencyBlockState;
  readonly counterKey: (request: SeriesKey) => string;
}

const ENVIRONMENTS = ["homologacao", "producao"] as const;

/** Refuse a write made for a CNPJ that is no longer the owner's. No profile: nothing to hold. */
export function assertIssuer(profiles: ReadonlyMap<string, EmitterProfile>, ownerId: string, issuerCnpj: string): void {
  const stored = profiles.get(ownerId);
  if (stored !== undefined && stored.cnpj !== issuerCnpj) throw issuerChanged(ownerId);
}

function assertSettled(state: MemoryIssuerState, ownerId: string, cnpj: string): void {
  const theirs = (one: { ownerId: string; issuerCnpj: string }) => one.ownerId === ownerId && one.issuerCnpj === cnpj;
  const blocks = [...state.blocks.values()].filter((block) => theirs(block) && block.settledAt === null).map(state.blockState);
  assertNothingPending(pendingUnder({ documents: [...state.documents.values()].filter(theirs), blocks }));
}

/** The owner's series under a CNPJ, in both environments, with the key of each one's counter. */
function seriesUnder(state: MemoryIssuerState, ownerId: string, issuerCnpj: string) {
  const points = [...state.points.values()].filter((point) => point.ownerId === ownerId);
  return pointSeries(points).flatMap(({ point, series, kind }) =>
    ENVIRONMENTS.map((environment) => {
      const of = { issuerCnpj, environment, model: point.model, series };
      return { ...of, point, kind, key: state.counterKey(of) };
    }),
  );
}

function openCountersUnder(state: MemoryIssuerState, ownerId: string, cnpj: string): void {
  const all = seriesUnder(state, ownerId, cnpj);
  const taken = all.find(({ key, point }) => (state.seriesOwner.get(key) ?? point.id) !== point.id);
  if (taken !== undefined) throw seriesTaken(taken.series);
  for (const { key, point } of all) {
    state.seriesOwner.set(key, point.id);
    if (!state.counters.has(key)) state.counters.set(key, 1);
  }
}

export function saveMemoryProfile(state: MemoryIssuerState, profile: EmitterProfile, expected?: { readonly cnpj: string | null }): void {
  const { ownerId, cnpj } = profile;
  const stored = state.profiles.get(ownerId);
  if (stored !== undefined) {
    if (stored.cnpj !== (expected?.cnpj ?? cnpj)) throw profileMoved(ownerId);
    if (stored.cnpj !== cnpj) {
      assertSettled(state, ownerId, stored.cnpj);
      openCountersUnder(state, ownerId, cnpj);
    }
  }
  state.profiles.set(ownerId, profile);
}

function countersOf(state: MemoryIssuerState, ownerId: string): Array<{ readonly key: string; readonly counter: IssuerCounter }> {
  const profile = state.profiles.get(ownerId);
  if (profile === undefined) return [];
  const used = new Set([...state.documents.values(), ...state.blocks.values()].map((one) => state.counterKey(one)));
  return seriesUnder(state, ownerId, profile.cnpj)
    .filter(({ key }) => state.counters.has(key))
    .map(({ key, point, environment, model, series, kind }) => ({
      key,
      counter: { issuingPointId: point.id, environment, model, series, seriesKind: kind, nextNumber: state.counters.get(key) ?? 1, started: used.has(key) },
    }))
    .sort(({ counter: a }, { counter: b }) => a.series - b.series || a.model.localeCompare(b.model) || a.environment.localeCompare(b.environment));
}

export function memoryIssuerMethods(state: MemoryIssuerState): IssuerCounterStore {
  return {
    listIssuerCounters: async (ownerId) => countersOf(state, ownerId).map(({ counter }) => counter),
    async setFirstNumbers({ ownerId, issuerCnpj, issuingPointId, environment, numbers }) {
      assertIssuer(state.profiles, ownerId, issuerCnpj);
      const counters = countersOf(state, ownerId).filter(({ counter }) => counter.issuingPointId === issuingPointId);
      for (const { series } of numbers) {
        const current = counters.find(({ counter }) => counter.series === series && counter.environment === environment)?.counter;
        if (current === undefined) throw new FiscalDocumentError("NOT_FOUND", `no counter for series ${series} on issuing point ${issuingPointId}.`);
        if (current.started) throw new FiscalDocumentError("TRANSITION_REFUSED", `series ${series} already has numbers in use.`);
      }
      const writes = numbers.flatMap(({ series, first }) =>
        counters.filter(({ counter }) => counter.series === series && !counter.started).map(({ key }) => ({ key, first })),
      );
      for (const { key, first } of writes) state.counters.set(key, first);
    },
  };
}
