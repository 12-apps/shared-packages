/**
 * The one map between a role's stored level and the word the network panels
 * use for it (FUT-8315): `every_store` is the panel's `stores`, `management`
 * stays `management`, and `one_store` is `store`. The reads map a row with
 * {@link PANEL_LEVEL}, and the network-roles writes map the wire back with
 * {@link LEVEL_OF_PANEL}. No other file keeps a copy.
 */
import { isRoleLevel, type RoleLevel } from './role-levels';

/** A level as the network panels say it (react `NetworkRoleLevel`). */
export type PanelLevel = 'stores' | 'management' | 'store';

/** The panel's word for each stored level. */
export const PANEL_LEVEL: Readonly<Record<RoleLevel, PanelLevel>> = {
  every_store: 'stores',
  management: 'management',
  one_store: 'store',
};

/** The stored level of each panel word: the inverse of {@link PANEL_LEVEL}. */
export const LEVEL_OF_PANEL: Readonly<Record<PanelLevel, RoleLevel>> = {
  stores: 'every_store',
  management: 'management',
  store: 'one_store',
};

/** The panel's word for a stored level, or null for a level the panels do not show. */
export function panelLevelOf(level: string): PanelLevel | null {
  return isRoleLevel(level) ? PANEL_LEVEL[level] : null;
}
