/**
 * A role as the network's role screens show it (FUT-8315): the store's chain
 * read (`./store-chain-read`) and the network's Papéis read
 * (`./network-roles`) build their records here, so a role reads the same in
 * both. A holder is whoever holds the name where it resolves to this row
 * (R2-2: the place's own role, else the root's).
 */
import type { ChainRoleRow } from './chain-db';
import type { NetworkHolding, NetworkTeamCtx, NetworkTree } from './network-team-tree';
import { treeRole } from './network-team-tree';
import { panelLevelOf, type PanelLevel } from '../panel-level';
import { parseRolePermissions } from './permissions-format';
import { isCatalogTemplate } from '../governance';
import { createRoleDisplay } from './role-display';
import { ownerRolesOf } from './roster-policy';

/** A role record, with the holders its read gives it. */
export interface RoleRecordOf<H> {
  id: string;
  name: string;
  label: string;
  description: string | null;
  system: boolean;
  owner: boolean;
  level: PanelLevel;
  /** For a role a place below the root owns, at any level: that place. */
  storeId?: string;
  permissions: readonly string[] | '*';
  holders: H[];
}

/** Builds one request's role records: the reader's words, chosen once. */
type RoleRecordBuilder = <H>(row: ChainRoleRow, holders: H[]) => RoleRecordOf<H> | null;

/** The record builder of one request, for the tree's live roles. */
export function roleRecordBuilder(ctx: NetworkTeamCtx, tree: NetworkTree): RoleRecordBuilder {
  const catalog = ctx.config.catalog;
  const display = createRoleDisplay(catalog, catalog.tenantRoleSeeds, ctx.locale);
  const templates = { roles: catalog.roleTemplates };
  const owners = new Set(ownerRolesOf(ctx.config));
  return <H>(row: ChainRoleRow, holders: H[]): RoleRecordOf<H> | null => {
    const level = panelRowLevel(tree, row);
    if (level === null || row.clientId === null) return null;
    const system = isCatalogTemplate(templates, row.name);
    // Whose the role is reads from its owner, never from its level (FUT-8315 F1).
    const own = row.clientId !== tree.root.id;
    return {
      id: row.id,
      name: row.name,
      label: display({ name: row.name, description: row.description, kind: system ? 'SYSTEM' : 'CUSTOM' }).displayName,
      description: row.description,
      system,
      owner: owners.has(row.name),
      level,
      ...(own ? { storeId: row.clientId } : {}),
      permissions: parseRolePermissions(row.permissions),
      holders,
    };
  };
}

/**
 * Whether a row is a store's own role kept at `every_store`: a locked row (the
 * store's owner role) that the join leaves whole, level included, as the host's
 * trigger demands (FUT-8308). It is still that store's own role.
 */
function keptStoreRow(tree: NetworkTree, row: ChainRoleRow): boolean {
  if (row.level !== 'every_store' || row.clientId === null || row.clientId === tree.root.id) return false;
  return tree.byId.get(row.clientId)?.kind === 'store';
}

/**
 * The panel's level of a live row: a store's own role is `store` whether its
 * stored level is `one_store` or kept at `every_store` ({@link keptStoreRow}).
 */
export function panelRowLevel(tree: NetworkTree, row: ChainRoleRow): PanelLevel | null {
  return keptStoreRow(tree, row) ? 'store' : panelLevelOf(row.level);
}

/**
 * Of the tree's live roles, the panels': the root's, and each store's own role
 * (its `one_store` roles, and a locked one kept at `every_store`).
 */
export function panelRows(tree: NetworkTree, rows: readonly ChainRoleRow[]): ChainRoleRow[] {
  return rows.filter((row) => row.clientId === tree.root.id || row.level === 'one_store' || keptStoreRow(tree, row));
}

/** Whether a role named at a place resolves to this row there (R2-2: the place's own, else the root's). */
export function resolvesTo(
  tree: NetworkTree,
  live: readonly ChainRoleRow[],
  at: { placeId: string; role: string },
  row: ChainRoleRow,
): boolean {
  const place = tree.byId.get(at.placeId);
  return at.role === row.name && place !== undefined && treeRole(tree, live, at.role, place)?.id === row.id;
}

/** The holdings of this row, each as a person holder. */
export function peopleHolding(
  tree: NetworkTree,
  live: readonly ChainRoleRow[],
  holdings: readonly NetworkHolding[],
  row: ChainRoleRow,
  nameOf: (userId: string) => string,
): { key: string; label: string; placeId: string; invite: false }[] {
  return holdings
    .filter((holding) => resolvesTo(tree, live, holding, row))
    .map((holding) => ({ key: holding.userId, label: nameOf(holding.userId), placeId: holding.placeId, invite: false as const }));
}
