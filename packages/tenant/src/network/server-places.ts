/**
 * The single-place routes: `DELETE /network/places/:id` and the address
 * check `GET /network/address`. Each reads the place it acts at, checks the
 * caller's manage grant covers it, then acts; a refusal is answered with its
 * status (403, 404, 409, 422), a failure is thrown on (a logged 500).
 */
import type { TenantPlace, TenantPlacesPort } from '../port';
import { covers, type TenantNetworkAccess } from './access';
import { TENANT_NETWORK_MANAGE } from './permissions';
import { TenantPlaceError, type TenantPlaces } from './places-types';
import { TenantNetworkRefusal, problemOf, refusalResponse } from './server-errors';
import type { TenantNetworkRequest as WireRequest, TenantNetworkResponse as WireResponse } from './wire';

export interface PlaceRouteContext<Tx> {
  port: TenantPlacesPort<Tx>;
  places: TenantPlaces<Tx>;
  transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T>;
}

/** The place at `id`, refused when missing (404) or not covered by a manage grant (403). */
async function managed<Tx>(
  ctx: PlaceRouteContext<Tx>,
  access: TenantNetworkAccess,
  id: string,
  field: string,
  tx?: Tx,
): Promise<TenantPlace> {
  const place = await ctx.places.placeOf(id, tx);
  if (place === null) {
    throw new TenantNetworkRefusal({
      path: field,
      code: 'unknown-place',
      message: `no place "${id}"`,
    });
  }
  if (!covers(access.at(TENANT_NETWORK_MANAGE), place)) {
    throw new TenantNetworkRefusal({
      path: field,
      code: 'forbidden',
      message: `you cannot manage the places at "${id}"`,
    });
  }
  return place;
}

/** Answer a refusal with its status, or throw the failure on. */
function refusedOrThrow(error: unknown, field: string): WireResponse {
  const problem = problemOf(error, '', field);
  if (problem === null) throw error;
  const ids = error instanceof TenantPlaceError && error.ids !== undefined ? { ids: [...error.ids] } : {};
  return refusalResponse(problem, ids);
}

/** Delete a group (`?confirm=true` for one holding other groups); answers the ids deleted, the group first. */
export async function deletePlace<Tx, TActor>(
  ctx: PlaceRouteContext<Tx>,
  access: TenantNetworkAccess,
  request: WireRequest<TActor>,
): Promise<WireResponse> {
  const id = request.params.id ?? '';
  const confirm = request.query.confirm === 'true';
  try {
    const deleted = await ctx.transaction(async (tx) => {
      await managed(ctx, access, id, 'id', tx);
      return ctx.places.delete(id, tx, { confirm });
    });
    return { status: 200, body: { data: { deleted } } };
  } catch (error) {
    return refusedOrThrow(error, 'id');
  }
}

function blankQuery(field: string): WireResponse {
  return refusalResponse({
    path: field,
    code: 'invalid',
    message: `"${field}" is required`,
  });
}

/** The address check's query, each value trimmed ('' when absent). */
function queryOf(query: Record<string, string | undefined>) {
  const read = (key: string) => query[key]?.trim() ?? '';
  return { parentId: read('parentId'), address: read('address'), exceptId: read('exceptId') };
}

/**
 * Whether an address is free below a parent, before the create form is sent.
 * Advisory only: the create checks it again in its own transaction, and the
 * host's unique index is what holds under concurrent creates.
 */
export async function checkAddress<Tx, TActor>(
  ctx: PlaceRouteContext<Tx>,
  access: TenantNetworkAccess,
  request: WireRequest<TActor>,
): Promise<WireResponse> {
  const { parentId, address, exceptId } = queryOf(request.query);
  if (parentId === '') return blankQuery('parentId');
  if (address === '') return blankQuery('address');
  try {
    await managed(ctx, access, parentId, 'parentId');
    const at = exceptId === '' ? { parentId } : { parentId, exceptId };
    const taken = await ctx.transaction((tx) => ctx.port.addressTaken(address, at, tx));
    return { status: 200, body: { data: { address, free: !taken } } };
  } catch (error) {
    return refusedOrThrow(error, 'parentId');
  }
}
