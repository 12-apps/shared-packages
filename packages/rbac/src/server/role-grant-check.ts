import type { RbacChainTx } from './chain-db';
import type { MembershipRow, RbacDbClient, RbacTransactionOptions } from './db';
import type { RbacNetworkPlace } from './network-team-port';

/**
 * A host's own condition on GRANTING a role, decided inside the grant.
 *
 * Governance answers who may grant which role. A host may hold a condition the
 * package knows nothing about, on what the grant would leave behind (how many
 * members end up holding a kind of role, say). Asked before the request
 * reaches the store, two simultaneous grants both read the state before either
 * wrote, and both pass. Asked here, the answer and the write are one
 * transaction (FUT-2434).
 *
 * Two steps, because they run in different places:
 *
 *  1. {@link RbacRoleGrantCheckOption.roleGrantCheck} runs BEFORE the
 *     transaction opens, once per grant. It says whether this grant has a
 *     condition at all, and is where the host reads anything it needs through
 *     a connection of its own: on a database with a single connection, such a
 *     read made inside the transaction waits on itself for ever.
 *  2. The {@link RbacRoleGrantCheck} it answers runs INSIDE the transaction,
 *     after the member and the role were found and before the link is written.
 */

/** One role about to be granted to one member. */
export interface RbacRoleGrant {
  readonly tenantId: string;
  readonly userId: string;
  readonly roleName: string;
}

/** The half of the condition that runs with the write. */
export interface RbacRoleGrantCheck {
  /**
   * What the grant's transaction runs at. Omitted, the transaction opens as it
   * does with no check. At the database's default level (READ COMMITTED on
   * Postgres) two transactions that each count and then write do not see each
   * other, so a check that COUNTS either asks for `Serializable` here or takes
   * a lock of its own in `beforeWrite`.
   */
  readonly isolationLevel?: RbacTransactionOptions['isolationLevel'];
  /**
   * Throw to refuse: nothing is written or audited, and the error reaches the
   * caller as it was thrown. The package folds only its own `RbacApiError`
   * into a response, so a host's error class keeps its own status.
   *
   * `tx` is the client the write uses, and `member` the membership as this
   * transaction read it, before the grant. Read through `tx` only.
   */
  beforeWrite(tx: RbacDbClient, member: MembershipRow): Promise<void>;
}

/** The config's own field, kept beside its contract (as `./grants` does). */
export interface RbacRoleGrantCheckOption {
  /**
   * OPTIONAL condition on `POST /team/:userId/roles` and
   * `TeamStore.grantCustomRoleToMember`. Answer `undefined` for a grant with
   * no condition; unbound, every grant that governance allows is written.
   *
   * A role that does not exist is asked about too, when the store is called
   * directly: refuse in `beforeWrite`, never here, and an unknown member or
   * role stays the 404 it is.
   */
  roleGrantCheck?: (
    grant: RbacRoleGrant,
  ) => Promise<RbacRoleGrantCheck | undefined> | RbacRoleGrantCheck | undefined;
}

/**
 * The same condition on a write that grants MANY roles at once (FUT-8996): the
 * network save and the network invite's acceptance. The same two steps, asked
 * once for the whole write rather than once per grant, so a host reads what it
 * needs for every store in one go.
 */
export interface RbacRoleGrantsCheck {
  /** As {@link RbacRoleGrantCheck.isolationLevel}, for the write's one transaction. */
  readonly isolationLevel?: RbacTransactionOptions['isolationLevel'];
  /**
   * Throw to refuse: nothing is written or audited, and the error reaches the
   * caller as it was thrown (a host's error class keeps its own status).
   *
   * Runs inside the write's transaction, before any grant is written and
   * before any newcomer is enrolled. `tx` is the client the write uses: read
   * through it only.
   */
  beforeWrite(tx: RbacChainTx): Promise<void>;
}

/**
 * What the write already read, handed to the check so the host counts from it
 * rather than reading it again (FUT-9038). The network save hands it; the
 * invite's acceptance hands none.
 */
export interface RbacRoleGrantsContext {
  /** The places of the network, each the very object the host's `RbacNetworkPort.places` answered. */
  readonly places: readonly RbacNetworkPlace[];
  /**
   * Every membership at the network's stores, active or not, as the save read
   * it before writing. A newcomer the save enrols is not in it. Read in the
   * save's one transaction when `roleGrantsCheckIsolation` is set.
   */
  readonly memberships: readonly MembershipRow[];
}

/** The config's own field for {@link RbacRoleGrantsCheck}. */
export interface RbacRoleGrantsCheckOption {
  /**
   * OPTIONAL condition on `POST /network-team/accesses` (a check with
   * `validateOnly` too) and `acceptNetworkInvite`. Called ONCE per write,
   * before its transaction, with every store role the write would newly give
   * (`tenantId` is the store; an `org:` grant writes no membership and is not
   * passed). Never called with an empty list, nor for a write the package
   * refuses on its own. Answer `undefined` for no condition; unbound, every
   * write that governance allows is written.
   *
   * `context` is what the network save read ({@link RbacRoleGrantsContext});
   * undefined on the invite's acceptance.
   */
  roleGrantsCheck?: (
    grants: readonly RbacRoleGrant[],
    context?: RbacRoleGrantsContext,
  ) => Promise<RbacRoleGrantsCheck | undefined> | RbacRoleGrantsCheck | undefined;
  /**
   * OPTIONAL, read only with `roleGrantsCheck` bound: the level of the network
   * save's ONE transaction, which then also holds the save's reads of who holds
   * what, its judging and the `roleGrantsCheck` call itself, before the write
   * (FUT-9038). A check that counts from the handed `context` sets
   * `'Serializable'`: two saves can then never both count before either wrote;
   * the loser fails with 40001 (Prisma's P2034), and the package does not retry
   * it. The check's own `isolationLevel` is ignored on the save while this is
   * set (the invite's acceptance still uses it). The chain transaction must
   * bind `RbacChainTx.chainReads`, or the save is refused before it reads or
   * writes anything. Unset, the save reads, asks and then opens its
   * transaction as before.
   */
  roleGrantsCheckIsolation?: RbacTransactionOptions['isolationLevel'];
}
