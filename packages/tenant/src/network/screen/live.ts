/**
 * A live event applied to the places the screen holds (FUT-9278), with no
 * read, through the same apply the screen's own acts use (`./model`):
 *
 *  - a place it holds takes the event's name, code and parent; moved under a
 *    parent it does not hold, it left what the caller reads, and goes with
 *    everything below it;
 *  - a place it does not hold, under a parent it holds, is added, managed
 *    where its parent is;
 *  - anything else is a place the caller does not read here, and is dropped;
 *  - a delete removes the places it holds and everything below them.
 *
 * An event that changes nothing (the echo of the screen's own act, already
 * applied from its answer) answers the same list, so nothing redraws.
 */
import type { TenantNetworkLiveEvent, TenantNetworkLivePlace, TenantNetworkTreePlace } from '../client-types';
import { applyCreate, applyDelete, applyPatch } from './model';

type Places = readonly TenantNetworkTreePlace[];

function same(held: TenantNetworkTreePlace, place: TenantNetworkLivePlace): boolean {
  return held.name === place.name && held.code === place.code && held.parentId === place.parentId;
}

function applyPlace(places: Places, place: TenantNetworkLivePlace): Places {
  const byId = new Map(places.map((each) => [each.id, each]));
  const parent = place.parentId === null ? undefined : byId.get(place.parentId);
  const held = byId.get(place.id);
  if (held === undefined) {
    return parent === undefined ? places : applyCreate(places, { ...place, canManage: parent.canManage });
  }
  if (place.parentId !== null && parent === undefined) return applyDelete(places, [place.id]);
  if (same(held, place)) return places;
  const patch = place.parentId === null ? { name: place.name, code: place.code } : { name: place.name, code: place.code, parentId: place.parentId };
  return applyPatch(places, place.id, patch);
}

/** The places once `event` is applied; the same list when it changes nothing. A `resync` is the screen's, never applied here. */
export function applyLiveEvent(places: Places, event: TenantNetworkLiveEvent): Places {
  if (event.kind === 'place') return applyPlace(places, event.place);
  if (event.kind === 'resync') return places;
  const held = new Set(places.map((each) => each.id));
  const gone = event.ids.filter((id) => held.has(id));
  return gone.length === 0 ? places : applyDelete(places, gone);
}
