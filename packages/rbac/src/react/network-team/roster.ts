import type { PlaceTree } from './tree';
import type { NetworkAccess, NetworkInvite, NetworkPerson, NetworkPlace } from './types';

/**
 * The list's model: the search, the place filter, the invites' order and cut,
 * and the blocks of "Por unidade" (contract C-Q1, C-Q2, E-Q3, C-Q11, R-Q2,
 * T-Q2). Pure, so the screen's rules are tested without a DOM.
 */

/** How many invites show before "Ver mais" (C-Q11). */
export const INVITES_SHOWN = 3;

/** Lower case, accents off: "Tomás" is found by "tomas". */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/** Whether any of `fields` holds the search. An empty search holds everywhere. */
export function matchesSearch(search: string, ...fields: readonly string[]): boolean {
  const needle = foldText(search);
  if (needle === '') return true;
  return fields.some((field) => foldText(field).includes(needle));
}

/** The accesses the place filter keeps: at the place, above it or below it (C-Q2). */
export function accessesFor(
  accesses: readonly NetworkAccess[],
  tree: PlaceTree,
  placeId: string | null,
): NetworkAccess[] {
  if (placeId === null) return [...accesses];
  return accesses.filter((access) => tree.related(access.placeId, placeId));
}

export interface RosterFilter {
  search: string;
  /** The place filter; null is "Unidades: todas". */
  placeId: string | null;
}

/** A person, with only the accesses the filter keeps. */
export interface PersonRow {
  person: NetworkPerson;
  accesses: NetworkAccess[];
}

/** "Por pessoa": the people the filter keeps, A to Z (C-Q1, C-Q2, R-Q1). */
export function personRows(
  people: readonly NetworkPerson[],
  tree: PlaceTree,
  filter: RosterFilter,
): PersonRow[] {
  return people
    .filter((person) => matchesSearch(filter.search, person.name, person.email))
    .map((person) => ({ person, accesses: accessesFor(person.accesses, tree, filter.placeId) }))
    .filter((row) => row.accesses.length > 0)
    .sort((a, b) => a.person.name.localeCompare(b.person.name, 'pt-BR'));
}

/** Expired first, then the newest sending, then by e-mail A to Z (E-Q3). */
export function compareInvites(a: NetworkInvite, b: NetworkInvite): number {
  if (a.expired !== b.expired) return a.expired ? -1 : 1;
  const bySent = Date.parse(b.sentAt) - Date.parse(a.sentAt);
  if (bySent !== 0) return bySent;
  return a.email.localeCompare(b.email, 'pt-BR');
}

/** An invite, with only the accesses the filter keeps. */
export interface InviteRow {
  invite: NetworkInvite;
  accesses: NetworkAccess[];
}

/** The invites the filter keeps, in their order (E-Q3, C-Q11: the place first). */
export function inviteRows(
  invites: readonly NetworkInvite[],
  tree: PlaceTree,
  filter: RosterFilter,
): InviteRow[] {
  return [...invites]
    .sort(compareInvites)
    .filter((invite) => matchesSearch(filter.search, invite.email))
    .map((invite) => ({ invite, accesses: accessesFor(invite.accesses, tree, filter.placeId) }))
    .filter((row) => row.accesses.length > 0);
}

/**
 * The cut of C-Q11: 3 show and the rest wait behind "Ver mais N convites";
 * opened, all show. While searching every match shows and there is no button.
 */
export interface InviteCut<T> {
  shown: T[];
  /** How many "Ver mais" opens; 0 means no button. */
  hidden: number;
  /** Whether the button is there at all (open or closed). */
  toggle: boolean;
}

export function cutInvites<T>(rows: readonly T[], open: boolean, searching: boolean): InviteCut<T> {
  if (searching || rows.length <= INVITES_SHOWN) return { shown: [...rows], hidden: 0, toggle: false };
  if (open) return { shown: [...rows], hidden: 0, toggle: true };
  return { shown: rows.slice(0, INVITES_SHOWN), hidden: rows.length - INVITES_SHOWN, toggle: true };
}

/** One block of "Por unidade" (R-Q2). */
export interface UnitBlock {
  place: NetworkPlace;
  /** The people whose access is AT this place, with that access's roles. */
  people: { person: NetworkPerson; roles: readonly string[] }[];
  /** The invites with an access at this place, in their order. Never counted (R-Q12). */
  invites: { invite: NetworkInvite; roles: readonly string[] }[];
  /** The people who reach this place from an access above it (T-Q2). */
  fromAbove: NetworkPerson[];
}

function rolesAt(accesses: readonly NetworkAccess[], placeId: string): readonly string[] | null {
  const access = accesses.find((candidate) => candidate.placeId === placeId);
  return access ? access.roles : null;
}

function blockOf(
  place: NetworkPlace,
  people: readonly NetworkPerson[],
  invites: readonly NetworkInvite[],
  tree: PlaceTree,
): UnitBlock {
  const above = new Set(tree.ancestorsOf(place.id));
  const here = people.flatMap((person) => {
    const roles = rolesAt(person.accesses, place.id);
    return roles ? [{ person, roles }] : [];
  });
  const hereIds = new Set(here.map((row) => row.person.userId));
  return {
    place,
    people: here,
    invites: invites.flatMap((invite) => {
      const roles = rolesAt(invite.accesses, place.id);
      return roles ? [{ invite, roles }] : [];
    }),
    fromAbove: people.filter(
      (person) =>
        !hereIds.has(person.userId) && person.accesses.some((access) => above.has(access.placeId)),
    ),
  };
}

/**
 * "Por unidade": one block per place in the tree's order, the filter's place
 * and below (C-Q2). While searching, a place with no match is hidden; with no
 * search an empty place stays (R-Q2).
 */
export function unitBlocks(
  people: readonly NetworkPerson[],
  invites: readonly NetworkInvite[],
  tree: PlaceTree,
  filter: RosterFilter,
): UnitBlock[] {
  const inFilter = filter.placeId === null ? null : tree.subtreeOf(filter.placeId);
  const matchedPeople = people
    .filter((person) => matchesSearch(filter.search, person.name, person.email))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const matchedInvites = [...invites]
    .sort(compareInvites)
    .filter((invite) => matchesSearch(filter.search, invite.email));
  const searching = foldText(filter.search) !== '';
  return tree.places
    .filter((place) => inFilter === null || inFilter.has(place.id))
    .map((place) => blockOf(place, matchedPeople, matchedInvites, tree))
    .filter((block) => !searching || block.people.length > 0 || block.invites.length > 0);
}

/** "Marina" out of "Marina Duarte". */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** "20/12", the day and month of an ISO date, in the reader's own clock. */
export function dayMonth(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
}
