/**
 * The OPTIONAL role-levels port (FUT-8301). Bound, a host turns on role levels
 * over its `org:` chain: grants and roles are read and written through the
 * chain seam (`./chain-db`), and the role writes follow the level rules.
 * Unbound, nothing changes: the package behaves exactly as before, which keeps
 * a host with no chain (and no `roles.level` column) where it is.
 */
import type { RbacCopySource } from '../core/copy';

import type { RbacChainDbProvider } from './chain-db';

/** The refusals the role-level writes answer with — the host's words. */
export interface RbacLevelMessages {
  /** A level change leaves people with the role where it no longer exists (E-P1). */
  heldOutside: (names: readonly string[]) => string;
  /** Archiving a role somebody holds, a pending invite included (C-P5). */
  roleInUse: (names: readonly string[]) => string;
  /** A store changing a role of its network (R-P9). */
  networkRole: string;
  /** A level or a place this writer may not write a role at (R-P3). */
  rootOnly: string;
  /** A `one_store` role not owned by its store, or a network role owned by one. */
  levelOwner: string;
  /** A level the package does not know. */
  invalidLevel: string;
}

/** A pending invite that carries roles, as the host's invite store keeps it. */
export interface RbacLevelInviteHolder {
  email: string;
  /** The scope the invite gives access at: a store id or `org:<id>`. */
  scope: string;
  roleNames: readonly string[];
}

export interface RbacLevelsPort {
  /** The chain seam: a client that has `roles.level` and `role_assignments.role_client_id`. */
  db: RbacChainDbProvider;
  messages: RbacCopySource<RbacLevelMessages>;
  /**
   * The pending invites carrying any of `roleNames`, so that a holder not yet
   * signed up still counts. Unbound, invites count as holding nothing.
   */
  pendingInvites?: (roleNames: readonly string[]) => Promise<RbacLevelInviteHolder[]>;
}
