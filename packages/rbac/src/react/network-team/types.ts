/**
 * The network's team, as the Equipe da rede screen reads and writes it.
 *
 * These shapes are the screen's side of the network roster and grants
 * contracts. The host maps its own endpoints onto a {@link NetworkTeamPort};
 * the package knows no URL, no tenant and no role by name.
 */

/** What a place of the network's tree is. The root is the one `network`. */
export type NetworkPlaceKind = 'network' | 'group' | 'store';

/** One place of the tree. The host gives them in the tree's order. */
export interface NetworkPlace {
  id: string;
  name: string;
  /** Null for the root. */
  parentId: string | null;
  kind: NetworkPlaceKind;
}

/**
 * Where a role exists (contract R-Q4): in every store (`stores`), only in the
 * management, that is the network and its groups (`management`), or in one
 * store (`store`, with {@link NetworkRole.storeId}).
 */
export type NetworkRoleLevel = 'stores' | 'management' | 'store';

export interface NetworkRole {
  /** The role's key, what a grant carries. */
  name: string;
  /** What the screen shows. Only a label (ADR 0117): nothing here reads it. */
  label: string;
  level: NetworkRoleLevel;
  /** The store a `store` role belongs to. */
  storeId?: string;
  /**
   * A `stores` role that is given only at a store, never at the network or a
   * group (a courier's role). The host says so; the package never guesses it.
   */
  onlyAtStore?: boolean;
}

/** One access: roles at a place, valid there and in everything below it. */
export interface NetworkAccess {
  placeId: string;
  roles: readonly string[];
}

export interface NetworkPerson {
  userId: string;
  name: string;
  email: string;
  accesses: readonly NetworkAccess[];
}

/** An invite not accepted yet (contract E-Q3). */
export interface NetworkInvite {
  id: string;
  email: string;
  /** ISO date-time the invite was (last) sent. */
  sentAt: string;
  /** ISO date-time its term ends. */
  expiresAt: string;
  /** Past its term. The server decides; the screen only shows it. */
  expired: boolean;
  accesses: readonly NetworkAccess[];
}

/**
 * What the viewer may give (contract R-Q5): the places at which they manage
 * the team (they may give there and below), and the roles whose permissions
 * they hold. Computed by the server from permissions, never from role names.
 */
export interface NetworkTeamViewer {
  managePlaceIds: readonly string[];
  grantableRoles: readonly string[];
}

/** One read of the screen's data. */
export interface NetworkTeamSnapshot {
  places: readonly NetworkPlace[];
  roles: readonly NetworkRole[];
  people: readonly NetworkPerson[];
  invites: readonly NetworkInvite[];
  viewer: NetworkTeamViewer;
}

/**
 * One place's change in a save: explicit grants and revokes (ADR 0267), never
 * "set the roles to".
 */
export interface NetworkAccessChange {
  placeId: string;
  grant: readonly string[];
  revoke: readonly string[];
}

/**
 * A write's answer. A refusal carries the server's own sentence; a lost answer
 * (the request never came back) is a thrown error, which the screen words
 * itself.
 */
export type NetworkTeamWriteResult = { ok: true } | { ok: false; message: string };

/**
 * The host's error reporter on a network screen's port, the shape the
 * discounts screens take: an unexpected throw (a host port's bug, not only a
 * dropped connection) reaches the host's error tracking before the screen
 * words it. The host passes its own reporter and filters what it does not
 * count as an incident.
 */
export type NetworkErrorReporter = (error: unknown, context: string) => void;

/**
 * The host's side of the screen. Every write is one act: all of its changes go
 * through, or none does.
 */
export interface NetworkTeamPort {
  /**
   * The team, or null when the place is in no network: a final answer, which
   * the screen says as such and never reads again for (FUT-8315).
   */
  load(): Promise<NetworkTeamSnapshot | null>;
  /** The host's error reporter: a failed read's own error, before the screen shows it failed. */
  onError?: NetworkErrorReporter | undefined;
  /** Every place's grants and revokes of one person, in one act. */
  saveAccesses(userId: string, changes: readonly NetworkAccessChange[]): Promise<NetworkTeamWriteResult>;
  /** A new invite with its accesses. */
  invite(email: string, accesses: readonly NetworkAccess[]): Promise<NetworkTeamWriteResult>;
  /** An invite's accesses, changed before it is accepted. */
  saveInvite(inviteId: string, changes: readonly NetworkAccessChange[]): Promise<NetworkTeamWriteResult>;
  /** Sends it again, with a new term from today. */
  resendInvite(inviteId: string): Promise<NetworkTeamWriteResult>;
  /** Removes it; its link stops working. */
  cancelInvite(inviteId: string): Promise<NetworkTeamWriteResult>;
}
