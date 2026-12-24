/**
 * The network team (FUT-8305): who has which access at each place of a
 * network, read in one answer and changed in one act. This file holds the
 * OPTIONAL host port and the wire shapes; the read is `./network-team-read`,
 * the save `./network-team-save`, the routes `./routes-network-team`.
 *
 * The port is the host's tree and nothing else. Who holds what is read from
 * the tables this package owns: the membership links at the stores, and the
 * `org:` grants at the network and its groups (`./chain-db`). The routes mount
 * only when this port AND the `levels` port are bound: an access at a group is
 * an `org:` grant whose role resolves by the chain rule (R2-2).
 */
import type { RbacCopySource } from '../core/copy';

/** A place of the network, as the host's tree has it. */
export interface RbacNetworkPlace {
  id: string;
  name: string;
  /** The place above; `null` only at the root. */
  parentId: string | null;
  kind: 'network' | 'group' | 'store';
}

/** An access: roles at one place, which reach that place and everything below it. */
export interface RbacNetworkAccess {
  placeId: string;
  roles: string[];
}

/** A pending invite, as the host's invite store keeps it (written by FUT-8307). */
export interface RbacNetworkInvite {
  id: string;
  email: string;
  sentAt: string;
  expiresAt: string;
  expired: boolean;
  accesses: RbacNetworkAccess[];
}

/** The refusals of the network save — the host's words. */
export interface RbacNetworkMessages {
  /** E-Q4, at a store: the role is not there. */
  roleMissingAtStores: (role: string) => string;
  /** E-Q4, at the network or a group. */
  roleMissingHere: (role: string) => string;
  /** The place is not one of the network's. */
  placeOutside: string;
  /** The writer holds no `team:manage` at the place or above it (R-Q5). */
  placeNotReached: string;
  /** The role has a permission the writer does not hold there (R-Q5). */
  roleNotHeld: (role: string) => string;
  /** Only an owner takes an owner role off, at a group or the root (nobody gives one here). */
  ownerOnly: (role: string) => string;
  /** The person holds an access above the place, at a place the writer does not reach. */
  fromAbove: (name: string) => string;
  /** A store grant on the person's disabled membership there: the store turns it back on. */
  memberDisabled: (name: string) => string;
  /** The user id is no user the directory knows. */
  unknownPerson: string;
  /** One role given and taken at the same place in one save. */
  grantAndRevoke: (role: string) => string;
  /** R-Q7: nobody would remain an owner of the network. */
  lastNetworkOwner: string;
  /** The save refused: nothing was written. */
  saveRefused: string;
  /** A membership the save read was removed while it saved (409): reload and try again. */
  staleTeam: string;
}

/**
 * The OPTIONAL network-team port. `places(tenantId)` answers the network the
 * tenant belongs to, root first and in the tree's order (a place after its
 * parent); an empty list when the tenant is in no network.
 */
export interface RbacNetworkPort {
  places(tenantId: string): Promise<readonly RbacNetworkPlace[]>;
  /** The pending invites at these places. Unbound, no invites are listed. */
  invites?(placeIds: readonly string[]): Promise<readonly RbacNetworkInvite[]>;
  messages: RbacCopySource<RbacNetworkMessages>;
}

/** A role as the panel offers it: where it exists, and for a store's own role, which store. */
export interface NetworkTeamRole {
  name: string;
  label: string;
  level: 'stores' | 'management' | 'store';
  storeId?: string;
}

export interface NetworkTeamPerson {
  userId: string;
  name: string;
  email: string;
  /** One per place, the roles given AT that place (the origin), in the tree's order. */
  accesses: RbacNetworkAccess[];
}

/** One place of the "Por unidade" view (R-Q2, T-Q2). */
export interface NetworkTeamBlock {
  placeId: string;
  /** The people whose access is AT this place. */
  userIds: string[];
  /** The people with an access at a place above it; invites never count (R-Q12). */
  fromAbove: { count: number; names: string[] };
}

export interface NetworkTeamViewer {
  /** The places where the viewer holds `team:manage`, at or below their own. */
  managePlaceIds: string[];
  /** The roles the viewer may give at one of those places at least. */
  grantableRoles: string[];
}

export interface NetworkTeamSnapshot {
  places: RbacNetworkPlace[];
  roles: NetworkTeamRole[];
  people: NetworkTeamPerson[];
  invites: RbacNetworkInvite[];
  viewer: NetworkTeamViewer;
  /** Only with `view=place`. */
  blocks?: NetworkTeamBlock[];
}

/** One role at one place, the unit the save gives or takes. */
export interface NetworkRoleAtPlace {
  place: string;
  role: string;
}

export interface NetworkAccessSaveInput {
  validateOnly?: boolean;
  people: { userId: string; grant: NetworkRoleAtPlace[]; revoke: NetworkRoleAtPlace[] }[];
}

/** What the save changed, per person: only what was not already so. */
export interface NetworkAccessSaveResult {
  validateOnly: boolean;
  results: { userId: string; granted: NetworkRoleAtPlace[]; revoked: NetworkRoleAtPlace[] }[];
}

const ORG_PREFIX = 'org:';

/** The scope an access at a place is stored under: a store is itself, the rest `org:<id>`. */
export function scopeOfPlace(place: Pick<RbacNetworkPlace, 'id' | 'kind'>): string {
  return place.kind === 'store' ? place.id : `${ORG_PREFIX}${place.id}`;
}
