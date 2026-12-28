/**
 * A live event applied to the places the screen holds (FUT-9278), with no
 * read, through the same apply the screen's own acts use (`./model`). What
 * the event alone cannot tell (what came with a place into reach, a manage
 * the caller may hold by its own grant) is never guessed: what is certain is
 * applied and the answer asks for a quiet read (`resync`).
 *
 *  - a place it holds takes the event's name and code. A place whose parent
 *    did not change is only renamed, even when that parent is not held (a
 *    granted group, or a top the server's cap cut).
 *  - moved under a parent it holds: if that parent manages, the place and
 *    everything below it manage; if not, each keeps its own manage (it may be
 *    the caller's own grant) and the screen reads again.
 *  - moved under a parent it does not hold: a place whose old parent was held
 *    goes with everything below it, and the screen reads again (a grant of
 *    its own may still cover it, and the read brings it back as a top); a place
 *    whose old parent was not held is read by its own grant, so it stays, as
 *    a top, and the screen reads again.
 *  - a place it does not hold, under a parent it holds, is added, managed
 *    where its parent is. Unless the event says it was `created`, it came
 *    into reach with places below it that no event carries, and the screen
 *    reads again.
 *  - anything else is a place the caller does not read here, and is dropped;
 *  - a delete removes the places it holds and everything below them;
 *  - a `resync` changes nothing here and asks for the read.
 *
 * An event that changes nothing (the echo of the screen's own act, already
 * applied from its answer) answers the same list, so nothing redraws.
 */
import type { TenantNetworkLiveEvent, TenantNetworkLivePlace, TenantNetworkTreePlace } from '../client-types';
import { applyCreate, applyDelete, applyPatch, buildTree, findNode, walk } from './model';

type Places = readonly TenantNetworkTreePlace[];

/** The places once an event is applied, and whether the screen must read again quietly. */
interface TenantNetworkLiveApplied {
  readonly places: Places;
  readonly resync: boolean;
}

const certain = (places: Places): TenantNetworkLiveApplied => ({
  places,
  resync: false,
});
const readAgain = (places: Places): TenantNetworkLiveApplied => ({
  places,
  resync: true,
});

function same(held: TenantNetworkTreePlace, place: TenantNetworkLivePlace): boolean {
  return held.name === place.name && held.code === place.code && held.parentId === place.parentId;
}

/** The place and everything below it manage. */
function manageBelow(places: Places, id: string): Places {
  const top = findNode(buildTree(places), id);
  const below = new Set(top ? walk([top]).map(({ node }) => node.place.id) : [id]);
  return places.map((place) => (below.has(place.id) && !place.canManage ? { ...place, canManage: true } : place));
}

function applyMove(
  places: Places,
  held: TenantNetworkTreePlace,
  place: TenantNetworkLivePlace,
  parentId: string,
): TenantNetworkLiveApplied {
  const byId = new Map(places.map((each) => [each.id, each]));
  const parent = byId.get(parentId);
  const oldParentHeld = held.parentId !== null && byId.has(held.parentId);
  if (parent === undefined && oldParentHeld) return readAgain(applyDelete(places, [place.id]));
  const moved = applyPatch(places, place.id, {
    name: place.name,
    code: place.code,
    parentId,
  });
  if (parent?.canManage === true) return certain(manageBelow(moved, place.id));
  return readAgain(moved);
}

function applyPlace(places: Places, place: TenantNetworkLivePlace, created: boolean): TenantNetworkLiveApplied {
  const held = places.find((each) => each.id === place.id);
  if (held !== undefined) {
    if (same(held, place)) return certain(places);
    if (place.parentId !== held.parentId && place.parentId !== null) return applyMove(places, held, place, place.parentId);
    return certain(applyPatch(places, place.id, { name: place.name, code: place.code }));
  }
  const parent = place.parentId === null ? undefined : places.find((each) => each.id === place.parentId);
  if (parent === undefined) return certain(places);
  return {
    places: applyCreate(places, { ...place, canManage: parent.canManage }),
    resync: !created,
  };
}

/** The places once `event` is applied (the same list when it changes nothing), and whether to read again quietly. */
export function applyLiveEvent(places: Places, event: TenantNetworkLiveEvent): TenantNetworkLiveApplied {
  if (event.kind === 'place') return applyPlace(places, event.place, event.created === true);
  if (event.kind === 'resync') return readAgain(places);
  const held = new Set(places.map((each) => each.id));
  const gone = event.ids.filter((id) => held.has(id));
  return certain(gone.length === 0 ? places : applyDelete(places, gone));
}

/** Every event applied in order; a read is asked for when any one asks for it. */
export function applyLiveEvents(places: Places, events: readonly TenantNetworkLiveEvent[]): TenantNetworkLiveApplied {
  return events.reduce<TenantNetworkLiveApplied>((done, event) => {
    const next = applyLiveEvent(done.places, event);
    return { places: next.places, resync: done.resync || next.resync };
  }, certain(places));
}
