/**
 * Where the current CNPJ's numbering stands (FUT-5084): the next number of
 * every series, and where a series that has not started yet will start — a store
 * that issued under this CNPJ elsewhere continues that sequence.
 */

import { FiscalDocumentError } from "./errors";
import type { FiscalStore, IssuerCounter, IssuerCounterStore } from "./ports";
import type { IssuingPoint } from "./profile";
import type { Deps } from "./service-profile";

const MAX_NUMBER = 999_999_999;

export interface FirstNumbersInput {
  readonly ownerId: string;
  readonly issuingPointId: string;
  readonly online?: number;
  readonly contingency?: number;
}

function counterStore(store: FiscalStore): IssuerCounterStore {
  const candidate = store as FiscalStore & Partial<IssuerCounterStore>;
  if (typeof candidate.listIssuerCounters !== "function" || typeof candidate.setFirstNumbers !== "function") {
    throw new FiscalDocumentError("NOT_SUPPORTED", "this FiscalStore does not answer its counters (IssuerCounterStore).");
  }
  return candidate as FiscalStore & IssuerCounterStore;
}

/** The next number of every series of the owner's points under its CURRENT CNPJ, in both environments, by series. */
export async function nextNumbers(deps: Deps, ownerId: string): Promise<IssuerCounter[]> {
  return counterStore(deps.config.store).listIssuerCounters(ownerId);
}

function firstOf(series: number | null, first: number | undefined, point: IssuingPoint): Array<{ series: number; first: number }> {
  if (first === undefined) return [];
  if (series === null) throw new FiscalDocumentError("INVALID_INPUT", `issuing point ${point.id} has no contingency series.`);
  return [{ series, first }];
}

/**
 * Set where a point's series start under the current CNPJ. Refused with
 * `TRANSITION_REFUSED`, changing neither series, once one of them has a document
 * or a block in the environment the owner issues in.
 */
export async function setFirstNumbers(deps: Deps, input: FirstNumbersInput): Promise<void> {
  const store = counterStore(deps.config.store);
  const given = [input.online, input.contingency].filter((first) => first !== undefined);
  if (given.length === 0 || given.some((first) => !Number.isInteger(first) || first < 1 || first > MAX_NUMBER)) {
    throw new FiscalDocumentError("INVALID_INPUT", `a first number must be a whole number from 1 to ${MAX_NUMBER}.`);
  }
  const profile = await deps.ctx.requireProfile(input.ownerId);
  const point = await deps.ctx.requirePoint(input.ownerId, input.issuingPointId);
  await store.setFirstNumbers({
    ownerId: input.ownerId,
    issuerCnpj: profile.cnpj,
    issuingPointId: point.id,
    environment: profile.environment,
    numbers: [...firstOf(point.onlineSeries, input.online, point), ...firstOf(point.contingencySeries, input.contingency, point)],
  });
}
