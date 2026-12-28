import type { RoleFormCopy } from '../copy';
import type { NetworkRoleLevel } from './types';

/** Every word of the Papéis tab and its panel; the host states them all. */
export interface NetworkRolesCopy {
  /** The header button. */
  create: string;
  loading: string;
  loadFailed: string;
  retry: string;
  /**
   * The roles the root's plan withholds (FUT-8315), said under the page's
   * title: its own heading, what the plan would give, and the one action that
   * offers it, on a tap only.
   */
  locked: { title: string; body: string; action: string };
  blocks: Record<NetworkRoleLevel, { title: string; hint: string }>;
  row: {
    system: string;
    custom: string;
    /** "Personalizado · Savassi" for a role of one store. */
    ofStore: (kind: string, store: string) => string;
    allPermissions: string;
    permissions: (count: number) => string;
    people: (count: number) => string;
    summary: (permissions: string, people: string) => string;
    edit: string;
    view: string;
  };
  panel: {
    newTitle: string;
    close: string;
    namePlaceholder: string;
    nameRequired: string;
    systemStores: string;
    systemManagement: string;
    ownerLine: string;
    levelTitle: string;
    levels: Record<NetworkRoleLevel, { label: string; hint: string }>;
    whichStore: string;
    inUse: (names: readonly string[]) => string;
    delete: string;
    deleteConfirm: { title: string; body: string; confirm: string; cancel: string };
    lostAnswer: string;
  };
  /** The role form's own words (`RoleForm`); `cancelAction` is the read-only panel's way out. */
  form: RoleFormCopy;
  notices: { created: string; saved: string; deleted: string };
}
