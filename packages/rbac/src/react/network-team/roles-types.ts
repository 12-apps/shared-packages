import type { NetworkErrorReporter, NetworkPlace, NetworkRoleLevel } from './types';

/**
 * The shapes of the Papéis tab (contract T-P1 to C-P5), as the server will
 * answer them: every role with who holds it, the places, and what the viewer
 * may change. The host's endpoints implement {@link NetworkRolesPort}.
 */

/** One access to a role: a person, or a pending invite, at a place. */
export interface NetworkRoleHolder {
  /** The same person or invite at two places has the same key. */
  key: string;
  /** The person's name, or the invite's e-mail. */
  label: string;
  placeId: string;
  invite: boolean;
}

export interface NetworkRoleRecord {
  id: string;
  /** The role's identity, as accesses name it. */
  name: string;
  /** What the reader sees. */
  label: string;
  description: string | null;
  /** A ready role ("Sistema"): its name never changes. */
  system: boolean;
  /** The role that may do everything and is only read (R-P5). */
  owner: boolean;
  level: NetworkRoleLevel;
  /**
   * For `level: 'store'`, the one store that has it. On a store's chain read,
   * the store that owns the role at any level (FUT-8315 F1).
   */
  storeId?: string;
  /** A `'stores'` role offered only at a store itself. */
  onlyAtStore?: boolean;
  permissions: readonly string[] | '*';
  /** Everyone who has it, pending invites included. */
  holders: readonly NetworkRoleHolder[];
}

export interface NetworkRolesViewer {
  /** Places where the viewer holds `roles:manage`: the root, or groups (R-P3). */
  managePlaceIds: readonly string[];
  /** The permissions the viewer holds, so may put in a role (R-P6). */
  permissions: readonly string[] | '*';
}

export interface NetworkRolesSnapshot {
  places: readonly NetworkPlace[];
  roles: readonly NetworkRoleRecord[];
  viewer: NetworkRolesViewer;
}

export interface NetworkRoleInput {
  name: string;
  description: string | null;
  permissions: readonly string[];
  level: NetworkRoleLevel;
  storeId?: string;
}

/**
 * A refusal is the server's sentence. `field: 'name'` puts it on the name
 * (a taken name, E-P2 and R-P4); without it, it is said above the buttons
 * (someone would lose the role, E-P1; the plan, R-P7).
 */
export type NetworkRoleWriteResult = { ok: true } | { ok: false; message: string; field?: 'name' };

export interface NetworkRolesPort {
  load(): Promise<NetworkRolesSnapshot>;
  /** The host's error reporter: a failed read's own error, before the screen shows it failed. */
  onError?: NetworkErrorReporter | undefined;
  createRole(input: NetworkRoleInput): Promise<NetworkRoleWriteResult>;
  saveRole(roleId: string, input: NetworkRoleInput): Promise<NetworkRoleWriteResult>;
  /** Archives a custom role nobody has (C-P5). */
  deleteRole(roleId: string): Promise<NetworkRoleWriteResult>;
}
