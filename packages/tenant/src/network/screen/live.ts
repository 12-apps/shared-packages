/**
 * A live event applied to the places the screen holds (FUT-9278), with no
 * read, through the same apply the screen's own acts use (`./model`):
 *
 *  - a place it holds takes the event's name and code. Given a new parent it
 *    holds, it moves there, and it and everything below it take that parent's
 *    manage; given a new parent it does not hold, it left what the caller
 *    reads, and goes with everything below it. A place whose parent did not
 *    change is only renamed, even when that parent is not held (a granted
 *    group, or a top the server's cap cut);
 *  - a place it does not hold, under a parent it holds, is added, managed
 *    where its parent is. Unless the event says it was `created`, it came
 *    into reach with places below it that no event carries, and the screen
 *    also reads again quietly (`comesIntoReach`);
 *  - anything else is a place the caller does not read here, and is dropped;
 *  - a delete removes the places it holds and everything below them.
 *
 * An event that changes nothing (the echo of the screen's own act, already
 * applied from its answer) answers the same list, so nothing redraws.
 */
import type { TenantNetworkLiveEvent, TenantNetworkLivePlace, TenantNetworkTreePlace } from '../client-types';
import { applyCreate, applyDelete, applyPatch, buildTree, findNode, walk } from './model';

type Places = readonly TenantNetworkTreePlace[];

function same(held: TenantNetworkTreePlace, place: TenantNetworkLivePlace): boolean {
  return held.name === place.name && held.code === place.code && held.parentId === place.parentId;
}

/** The place and everything below it take `canManage`. */
function manageBelow(places: Places, id: string, canManage: boolean): Places {
  const top = findNode(buildTree(places), id);
  const below = new Set(top ? walk([top]).map(({ node }) => node.place.id) : [id]);
  return places.map((place) => (below.has(place.id) && place.canManage !== canManage ? { ...place, canManage } : place));
}

function applyHeld(places: Places, held: TenantNetworkTreePlace, place: TenantNetworkLivePlace): Places {
  if (same(held, place)) return places;
  const text = { name: place.name, code: place.code };
  if (place.parentId === held.parentId || place.parentId === null) return applyPatch(places, place.id, text);
  const parent = places.find((each) => each.id === place.parentId);
  if (parent === undefined) return applyDelete(places, [place.id]);
  return manageBelow(applyPatch(places, place.id, { ...text, parentId: place.parentId }), place.id, parent.canManage);
}

function applyPlace(places: Places, place: TenantNetworkLivePlace): Places {
  const held = places.find((each) => each.id === place.id);
  if (held !== undefined) return applyHeld(places, held, place);
  const parent = place.parentId === null ? undefined : places.find((each) => each.id === place.parentId);
  return parent === undefined ? places : applyCreate(places, { ...place, canManage: parent.canManage });
}

/** The places once `event` is applied; the same list when it changes nothing. A `resync` is the screen's, never applied here. */
export function applyLiveEvent(places: Places, event: TenantNetworkLiveEvent): Places {
  if (event.kind === 'place') return applyPlace(places, event.place);
  if (event.kind === 'resync') return places;
  const held = new Set(places.map((each) => each.id));
  const gone = event.ids.filter((id) => held.has(id));
  return gone.length === 0 ? places : applyDelete(places, gone);
}

/**
 * Whether `event` brings into reach a place that was not just created (moved
 * in from outside, or back): what is below it comes with no event, so the
 * screen reads again quietly.
 */
export function comesIntoReach(places: Places, event: TenantNetworkLiveEvent): boolean {
  if (event.kind !== 'place' || event.created === true) return false;
  const { id, parentId } = event.place;
  const ids = new Set(places.map((each) => each.id));
  return !ids.has(id) && parentId !== null && ids.has(parentId);
}
