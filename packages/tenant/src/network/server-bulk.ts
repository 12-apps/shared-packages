/**
 * `POST /network/places/bulk`: the places' one write (ADR 0248). One
 * all-or-nothing call in ONE host transaction: a row with an `id` patches it
 * (name, then code, then parent), a row without one creates a place.
 * `validateOnly` runs every rule and every read, then rolls back.
 *
 * Every row is checked against the caller's access at the place it touches,
 * read in the same transaction as the write: the place itself for a patch,
 * the parent for a create, and for a move also the destination, which must be
 * in the SAME network as the place and covered by a manage grant (a grant in
 * one network never reaches into another, N1). Any refusal in any row rolls
 * the whole call back; every refusal is answered, each naming its row.
 */
import type { TenantPlace } from '../port';
import { covers, networkOf, type TenantNetworkAccess } from './access';
import { TENANT_NETWORK_MANAGE } from './permissions';
import type { TenantPlaces } from './places-types';
import { TENANT_NETWORK_BULK_LIMIT } from './server-config';
import { TenantNetworkRefusal, problemOf, type TenantNetworkProblem } from './server-errors';

export interface TenantNetworkBulkRowResult {
  /** The row's position in `rows`. */
  index: number;
  /** The place written (on `validateOnly`, the id the create would have had, then rolled back). */
  id: string;
  action: 'created' | 'updated' | 'unchanged';
}

/** The answer to the places' bulk write: what was planned (or done), per row. */
export interface TenantNetworkBulkResult {
  validateOnly: boolean;
  results: TenantNetworkBulkRowResult[];
}

export type BulkBody = {
  rows: Record<string, unknown>[];
  validateOnly: boolean;
};

const CREATE_KEYS = new Set(['kind', 'parentId', 'name', 'address', 'code', 'contactEmail']);
const PATCH_KEYS = new Set(['id', 'name', 'code', 'parentId']);

function invalid(path: string, message: string): TenantNetworkProblem {
  return { path, code: 'invalid', message };
}

/** The keys a row may not carry: an unknown key, or a field a patch cannot change (`kind`, `address`). */
function rowKeyProblems(row: Record<string, unknown>, index: number): TenantNetworkProblem[] {
  const patch = row.id !== undefined;
  const allowed = patch ? PATCH_KEYS : CREATE_KEYS;
  return Object.keys(row)
    .filter((key) => !allowed.has(key))
    .map((key) =>
      invalid(`rows[${index}].${key}`, patch ? `"${key}" cannot be changed here` : `"${key}" is not a place field`),
    );
}

/** The call's envelope (`rows` a list, `validateOnly` a boolean), or the field that refuses it. */
export function bulkEnvelopeOf(
  body: unknown,
): { rows: unknown[]; validateOnly: boolean } | { problems: TenantNetworkProblem[] } {
  if (body === null || typeof body !== 'object') return { problems: [invalid('rows', '"rows" must be a list')] };
  const { rows, validateOnly } = body as {
    rows?: unknown;
    validateOnly?: unknown;
  };
  if (!Array.isArray(rows)) return { problems: [invalid('rows', '"rows" must be a list')] };
  if (validateOnly !== undefined && typeof validateOnly !== 'boolean') {
    return {
      problems: [invalid('validateOnly', '"validateOnly" must be a boolean')],
    };
  }
  return { rows, validateOnly: validateOnly === true };
}

/** The body, or the problems that refuse it before anything is read: the envelope, the cap, each row's keys. */
export function bulkBodyOf(body: unknown): BulkBody | { problems: TenantNetworkProblem[] } {
  const envelope = bulkEnvelopeOf(body);
  if ('problems' in envelope) return envelope;
  const { rows, validateOnly } = envelope;
  if (rows.length > TENANT_NETWORK_BULK_LIMIT) {
    return {
      problems: [invalid('rows', `at most ${TENANT_NETWORK_BULK_LIMIT} rows per call`)],
    };
  }
  const problems: TenantNetworkProblem[] = [];
  rows.forEach((row: unknown, index) => {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) {
      problems.push(invalid(`rows[${index}]`, 'a row must be an object'));
      return;
    }
    const { id } = row as { id?: unknown };
    if (id !== undefined && (typeof id !== 'string' || id === '')) {
      problems.push(invalid(`rows[${index}].id`, '"id" must be a non-empty string'));
    }
    problems.push(...rowKeyProblems(row as Record<string, unknown>, index));
  });
  if (problems.length > 0) return { problems };
  return { rows: rows as Record<string, unknown>[], validateOnly };
}

interface RowContext<Tx> {
  places: TenantPlaces<Tx>;
  manage: ReadonlySet<string>;
  tx: Tx;
}

function refuse(path: string, code: TenantNetworkProblem['code'], message: string): never {
  throw new TenantNetworkRefusal({ path, code, message });
}

/** A place the caller manages, read in the transaction; refused when missing or not covered. */
/** A place id, or a refusal on `field` (before any read). */
function placeIdOf(value: unknown, field: string): string {
  if (typeof value !== 'string' || value === '' || value.includes('/')) {
    refuse(field, 'invalid', `"${field}" must be a place id`);
  }
  return value;
}

async function managedPlace<Tx>(ctx: RowContext<Tx>, value: unknown, field: string) {
  const id = placeIdOf(value, field);
  const place = await ctx.places.placeOf(id, ctx.tx);
  if (place === null) refuse(field, 'unknown-place', `no place "${id}"`);
  if (!covers(ctx.manage, place)) refuse(field, 'forbidden', `you cannot manage the places at "${id}"`);
  return place;
}

async function createRow<Tx>(ctx: RowContext<Tx>, row: Record<string, unknown>): Promise<string> {
  if (row.kind === 'network') refuse('kind', 'kind', 'a network is not created here');
  const parent = await managedPlace(ctx, row.parentId, 'parentId');
  const created = await ctx.places.create(
    {
      kind: row.kind as 'group' | 'unit',
      parentId: parent.id,
      name: row.name as string,
      address: row.address as string,
      code: row.code as string | null | undefined,
      ...(row.contactEmail === undefined ? {} : { contactEmail: row.contactEmail as string }),
    },
    ctx.tx,
  );
  return created.id;
}

function nextCode(code: unknown): unknown {
  if (typeof code !== 'string') return code;
  const trimmed = code.trim();
  return trimmed === '' ? null : trimmed;
}

/** Patch one place: each field changed only when it differs; answers whether anything was written. */
/** The destination of a move: same network as `place` (N1), managed by the caller; refused otherwise. */
async function moveTarget<Tx>(ctx: RowContext<Tx>, place: TenantPlace, parentId: unknown): Promise<TenantPlace> {
  if (parentId === null) refuse('parentId', 'kind', 'a place stays in its network');
  const targetId = placeIdOf(parentId, 'parentId');
  const target = await ctx.places.placeOf(targetId, ctx.tx);
  if (target === null) refuse('parentId', 'unknown-place', `no place "${targetId}"`);
  if (networkOf(target) !== networkOf(place)) refuse('parentId', 'other-network', 'a place stays in its network');
  if (!covers(ctx.manage, target)) refuse('parentId', 'forbidden', `you cannot manage the places at "${target.id}"`);
  return target;
}

function renames(row: Record<string, unknown>, place: TenantPlace): boolean {
  return row.name !== undefined && (typeof row.name !== 'string' || row.name.trim() !== place.name);
}

/** Patch one place: each field changed only when it differs; answers whether anything was written. */
async function patchRow<Tx>(ctx: RowContext<Tx>, row: Record<string, unknown>): Promise<boolean> {
  const place = await managedPlace(ctx, row.id, 'id');
  let changed = false;
  if (renames(row, place)) {
    await ctx.places.rename(place.id, row.name as string, ctx.tx);
    changed = true;
  }
  const code = nextCode(row.code);
  if (row.code !== undefined && code !== place.code) {
    await ctx.places.setCode(place.id, code as string | null, ctx.tx);
    changed = true;
  }
  if (row.parentId !== undefined && row.parentId !== place.parentId) {
    const target = await moveTarget(ctx, place, row.parentId);
    changed = (await ctx.places.move(place.id, target.id, ctx.tx)) > 0 || changed;
  }
  return changed;
}

/** Thrown out of the host's transaction to roll it back with the outcome. */
class Rollback extends Error {
  constructor(
    readonly outcome: {
      problems: TenantNetworkProblem[];
      results: TenantNetworkBulkRowResult[];
    },
  ) {
    super('rollback');
    this.name = 'TenantNetworkRollback';
  }
}

async function runRows<Tx>(ctx: RowContext<Tx>, rows: Record<string, unknown>[]) {
  const problems: TenantNetworkProblem[] = [];
  const results: TenantNetworkBulkRowResult[] = [];
  for (const [index, row] of rows.entries()) {
    try {
      if (row.id === undefined) {
        results.push({
          index,
          id: await createRow(ctx, row),
          action: 'created',
        });
      } else {
        const changed = await patchRow(ctx, row);
        results.push({
          index,
          id: row.id as string,
          action: changed ? 'updated' : 'unchanged',
        });
      }
    } catch (error) {
      const problem = problemOf(error, `rows[${index}]`);
      if (problem === null) throw error;
      problems.push(problem);
    }
  }
  return { problems, results };
}

/**
 * Run the rows in ONE transaction. Answers the problems (nothing written) or
 * the results (written, or rolled back on `validateOnly`).
 */
export async function runBulk<Tx>(
  places: TenantPlaces<Tx>,
  transaction: <T>(work: (tx: Tx) => Promise<T>) => Promise<T>,
  access: TenantNetworkAccess,
  body: BulkBody,
): Promise<{
  problems: TenantNetworkProblem[];
  results: TenantNetworkBulkRowResult[];
}> {
  const manage = access.at(TENANT_NETWORK_MANAGE);
  try {
    return await transaction(async (tx) => {
      const outcome = await runRows({ places, manage, tx }, body.rows);
      if (outcome.problems.length > 0 || body.validateOnly) throw new Rollback(outcome);
      return outcome;
    });
  } catch (error) {
    if (error instanceof Rollback) return error.outcome;
    throw error;
  }
}
