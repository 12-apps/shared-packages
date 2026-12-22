/**
 * The tenant port: the ONLY way the package reaches the host's tenant row.
 *
 * The tenant row, its slugs and its domains stay the host's. The package never
 * maps them (Prisma refuses two models on one table, and a shared partial has
 * no foreign key into a host table), so it asks the host through these five
 * functions instead. Every one is required. (The tenant tree has a port of its
 * own, `TenantTreePort`, optional as a whole.)
 *
 * TRANSACTIONS. Every lifecycle step changes the tenant row and the package's
 * own rows together: a close flips the status, recounts the blockers (one
 * found rolls the flip back), replaces the closing row and writes the audit
 * line, all in ONE transaction the package opens through the host. So every
 * write takes the caller's transaction `tx` and must run on it, never on a
 * client of its own; `byId` takes it too, so a refusal reads the status the
 * transaction sees.
 */

/** What the package needs to know about one tenant. */
export interface TenantRecord<S extends string = string> {
  /** The host's tenant id, opaque to the package. */
  id: string;
  /** The tenant's CURRENT slug (never a former one the host keeps). */
  slug: string;
  /** The tenant row's current status: any value of the host's status set. */
  status: S;
  /**
   * The tenant's display name. Optional for the port as a whole, REQUIRED of
   * `bySlug` and `byId` once the host wires the lifecycle
   * (`createApiTenant({ lifecycle })`): its notices and the member close's
   * typed-name check read it, and a record without it there is refused as a
   * programming error (`TenantConfigError` on `port.bySlug`/`port.byId`).
   */
  name?: string;
}

/**
 * One tenant's place in the tenant tree, as the host stores it.
 *
 * The tree is ownership only (a company above its units, a unit above its
 * venues), of any depth. `path` is the materialized path the package computes
 * (`/<root id>/…/<own id>/`), so no tree read recurses.
 */
export interface TenantTreeNode {
  /** The host's tenant id. */
  id: string;
  /** The tenant directly above, or null for a standalone tenant (a root). */
  parentId: string | null;
  /** `/<root id>/…/<own id>/`; a root's is `/<own id>/`. */
  path: string;
  /**
   * The tenant's status, when the host's read carries it. Optional for the
   * tree alone; REQUIRED of `treeDescendants` once the lifecycle is wired, so
   * the open-descendants blocker costs that one read and no read per unit.
   */
  status?: string;
}

/**
 * A subtree move, planned and validated by the package. The host first locks
 * the subtree and the new parent (ADOPTING.md, "The tenant tree (opt-in)"), then
 * rewrites in ONE statement: every path starting with `fromPath` has that
 * prefix replaced by `toPath`, and the row `id` is re-pointed at `parentId`.
 */
export interface TenantTreeMove {
  /** The tenant that moves, everything below it moving with it. */
  id: string;
  /** Its new parent, or null to make it a root. */
  parentId: string | null;
  /**
   * The new parent's path as the package read it (null with no parent). The
   * host applies the move only while the parent's path still is this.
   */
  parentPath: string | null;
  /** The moving tenant's path before the move: the prefix replaced. */
  fromPath: string;
  /** Its path after the move: the replacement prefix. */
  toPath: string;
}

/**
 * `Tx` is the host's transaction client. The package never opens one itself:
 * it hands back whatever the host gave it, so the host's own writes and the
 * package's land in the same transaction.
 */
export interface TenantPort<S extends string = string, Tx = unknown> {
  /**
   * The tenant whose CURRENT slug is `slug`, or null when none is. A former
   * slug the host still keeps does not resolve here: kept slugs, tree-aware
   * lookups and the resolution cache go through `TenantSlugPort`
   * (`createApiTenant({ slugs })`, or `createTenantSlugs`).
   */
  bySlug(slug: string): Promise<TenantRecord<S> | null>;
  /**
   * The tenant with this id, or null when none exists. Read on `tx` when one
   * is given, so a step inside a transaction sees that transaction's row.
   */
  byId(id: string, tx?: Tx): Promise<TenantRecord<S> | null>;
  /**
   * Compare-and-set the tenant's status, ON `tx`: move it to `to` ONLY while
   * it is still `from` (`UPDATE … SET status = to WHERE id = id AND status =
   * from`). Resolves true when the row moved, false when it was not in `from`
   * (another request got there first). The package relies on that answer to
   * make every lifecycle step happen once, and on `tx` to roll the move back
   * when a later step of the same transaction refuses.
   */
  setStatusIf(id: string, from: S, to: S, tx: Tx): Promise<boolean>;
  /**
   * Erase the tenant row's own profile (name, contact, address, whatever the
   * host keeps on it) ON `tx`, inside the purge's transaction. The row itself
   * stays.
   */
  clearProfile(tx: Tx, id: string): Promise<void>;
  /** The tenant's IANA time zone (`America/Sao_Paulo`): reminders and purge dates are computed in it. */
  timeZone(id: string): Promise<string>;
}

/** The port's members, in a fixed order: what startup validation checks. */
export const TENANT_PORT_METHODS = [
  'bySlug',
  'byId',
  'setStatusIf',
  'clearProfile',
  'timeZone',
] as const satisfies readonly (keyof TenantPort)[];

/**
 * The tenant TREE's port: OPTIONAL as a whole, and every member required when
 * it is given (`createApiTenant`'s `tree`). A host with no tree passes none and
 * gets no `tenant.tree`; a host written against a release before the tree
 * boots unchanged. Same transaction rule as the tenant port: the one write
 * takes the caller's `tx`, required; the reads take it optionally.
 */
export interface TenantTreePort<Tx = unknown> {
  /**
   * One tenant's node, ONE read. Null when none exists. Read inside
   * `tx` when one is given, so a move's plan sees what its write will.
   */
  treeNode(id: string, tx?: Tx): Promise<TenantTreeNode | null>;
  /**
   * The tenant and every tenant above it, in ONE read (the ids are
   * the segments of its own path). Any order; empty when the tenant is unknown.
   */
  treeAncestors(id: string, tx?: Tx): Promise<TenantTreeNode[]>;
  /**
   * The tenant and every tenant below it at any depth, in ONE
   * indexed prefix read on the path. Any order; empty when the tenant is unknown.
   */
  treeDescendants(id: string, tx?: Tx): Promise<TenantTreeNode[]>;
  /**
   * Apply a planned move inside the caller's transaction (required: a write
   * never runs outside it): lock the subtree and the new parent, then ONE
   * rewrite statement (ADOPTING.md, "The tenant tree (opt-in)"). Answers the rows
   * written. 0 means the tree changed since the plan (the subtree is no longer
   * at `fromPath`, or the parent no longer at `parentPath`): nothing written.
   */
  moveSubtree(move: TenantTreeMove, tx: Tx): Promise<number>;
}

/** The tree port's members, in a fixed order: what startup validation checks when a tree is given. */
export const TENANT_TREE_PORT_METHODS = [
  'treeNode',
  'treeAncestors',
  'treeDescendants',
  'moveSubtree',
] as const satisfies readonly (keyof TenantTreePort)[];

/**
 * What a place is in a network: the network itself (always a root), a group
 * of places, or a unit (a leaf: nothing sits below a unit). The host names
 * each kind in its own words; these ids never reach a person.
 */
export type TenantPlaceKind = 'network' | 'group' | 'unit';

/** Every place kind, in a fixed order. */
export const TENANT_PLACE_KINDS = ['network', 'group', 'unit'] as const satisfies readonly TenantPlaceKind[];

/**
 * One place of a network, as the host stores it: a tree node with what a
 * person sees of it. `address` is the place's address segment (a slug, a
 * subdomain: the host's); `code` is the host's optional short reference,
 * unique among its siblings whatever the capitals.
 */
export interface TenantPlace extends TenantTreeNode {
  kind: TenantPlaceKind;
  name: string;
  address: string;
  /** Null when the place has none. */
  code: string | null;
}

/**
 * A place to create, planned by the package. The host writes ONE row on the
 * caller's transaction with these fields and its own new id, at the path
 * `${parentPath}${id}/` (`/${id}/` for a root), and answers the row written.
 */
export interface TenantPlaceDraft {
  kind: TenantPlaceKind;
  /** Null only for a network (a root). */
  parentId: string | null;
  /** The parent's path as the package read it in the same transaction; null with no parent. */
  parentPath: string | null;
  name: string;
  address: string;
  code: string | null;
}

/**
 * The network's places: the tree port EXTENDED (never replaced) with what a
 * network needs. Every tree member keeps its meaning; a host that binds only
 * `TenantTreePort` keeps working, and a host that adopts the network gives
 * this whole port (`createTenantPlaces`), every member required.
 *
 * Same transaction rule as the tree: every write takes the caller's `tx`,
 * required, and runs on it; every read takes it optionally. The package never
 * opens a transaction: a refusal or a failing host hook is thrown, and the
 * caller's transaction rolls every write of the act back.
 */
export interface TenantPlacesPort<Tx = unknown> extends TenantTreePort<Tx> {
  /** One place, ONE read; null when none exists. */
  place(id: string, tx?: Tx): Promise<TenantPlace | null>;
  /**
   * The place and every place below it at any depth, in ONE indexed prefix
   * read on the path (as `treeDescendants`). Any order; empty when unknown.
   */
  placesBelow(id: string, tx?: Tx): Promise<TenantPlace[]>;
  /** The places directly under `parentId`, in ONE read. Any order; empty for none. */
  placeChildren(parentId: string, tx?: Tx): Promise<TenantPlace[]>;
  /**
   * Whether `address` is already taken for a place under `parentId`, in the
   * host's scope (the whole platform, or the parent's subtree: the host
   * decides). `exceptId` is the place itself on a move, which never clashes
   * with its own address. One read, on `tx`.
   */
  addressTaken(address: string, at: { parentId: string | null; exceptId?: string }, tx: Tx): Promise<boolean>;
  /**
   * Write the planned place ON `tx` (one row, see `TenantPlaceDraft`) and
   * answer it. The write MUST fail (throw) when `draft.parentId` no longer
   * names a place (a delete since the plan, committed or still running). This
   * REQUIRES the parent foreign key (`ON DELETE NO ACTION` or `RESTRICT`): it
   * checks the latest rows and waits on the parent row's lock, where a
   * `NOT EXISTS` read in the statement sees only its snapshot and lets two
   * overlapping acts through. Without it the new place would sit under a
   * parent that is gone.
   */
  createPlace(draft: TenantPlaceDraft, tx: Tx): Promise<TenantPlace>;
  /** Set the place's name ON `tx`; answers the rows written (0: no such place). */
  renamePlace(id: string, name: string, tx: Tx): Promise<number>;
  /** Set (or, with null, clear) the place's code ON `tx`; answers the rows written. */
  setPlaceCode(id: string, code: string | null, tx: Tx): Promise<number>;
  /**
   * Delete every place named, ON `tx`, in ONE statement; answers the rows
   * deleted. The statement MUST delete NOTHING when any place NOT in `ids` has
   * its parent among `ids` (a place created below the group since the plan was
   * read, committed or still running). This REQUIRES the parent foreign key
   * (`ON DELETE NO ACTION` or `RESTRICT`): it checks the latest rows, waits on
   * a child insert in flight, and throws. A `NOT EXISTS` guard on the children
   * is NOT enough alone: under READ COMMITTED it reads a snapshot and takes no
   * lock, so a child inserted by a transaction not yet committed is missed and
   * every row goes. A guard is only extra protection on top of the key (or
   * enough under SERIALIZABLE, or with a parent-row lock both acts take). Any
   * answer other than `ids.length` is a refusal: `delete` throws
   * `TenantTreeError` `moved` and the caller's transaction rolls back. Never
   * delete the named rows and leave such a place behind: it would keep a
   * parent that no longer exists.
   */
  deletePlaces(ids: readonly string[], tx: Tx): Promise<number>;
}

/** The places port's own members (beyond the tree's), in a fixed order: what startup validation checks. */
export const TENANT_PLACES_PORT_METHODS = [
  'place',
  'placesBelow',
  'placeChildren',
  'addressTaken',
  'createPlace',
  'renamePlace',
  'setPlaceCode',
  'deletePlaces',
] as const satisfies readonly Exclude<keyof TenantPlacesPort, keyof TenantTreePort>[];
