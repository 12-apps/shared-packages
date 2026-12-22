import type { RbacLabels } from './labels';

/**
 * The roles a person holds, as the screens list them.
 *
 * A tenant's own role can have the same name as the member's tier. The two are
 * different things, so a list of names carries that name TWICE: the first is
 * the tier, the second is the tenant's role. Collapsing the list into a set is
 * what used to hide the role.
 */
interface HeldRoles {
  /** The tier (base role), or the empty string for a host whose model has none. */
  role: string;
  /** Every role held, the tier included. */
  roles: readonly string[];
}

/**
 * Every role held.
 *
 * @param stated The set the host states, or undefined to derive tier + extras.
 * @param extras The roles held beside the tier. The server leaves the tier's
 * system role out of these, so the tier's name here is the tenant's own role.
 */
export function heldRoles(
  tier: string,
  extras: readonly string[],
  stated?: readonly string[],
): string[] {
  const names = [...new Set(stated ?? [tier, ...extras])].filter((name) => name !== '');
  if (tier === '' || !extras.includes(tier)) return names;
  return [tier, tier, ...names.filter((name) => name !== tier)];
}

/** Every role held beside the tier; the tier's own entry is the one left out. */
export function additionalRoles({ role, roles }: HeldRoles): string[] {
  const tierAt = roles.indexOf(role);
  return roles.filter((_name, index) => index !== tierAt);
}

/**
 * The word for a role held beside the tier.
 *
 * A tenant's role named like the tier reads by its own name, as the role
 * dialog, the filter and the roles list already write it: the catalog's word
 * for that name is the word for the tier.
 */
export function additionalRoleLabel(name: string, tier: string, labels: RbacLabels): string {
  return name === tier ? name : labels.roleLabel(name);
}

/**
 * The roles the editor opens on: what can be granted and revoked.
 *
 * The tier's name opens unticked only when the server states that it is a role
 * of the tenant's own (`customRoleNames`) and the member does not hold it. With
 * no such statement the name counts as held, once: a held role that opened
 * unticked could not be revoked.
 */
export function editableRoles(held: HeldRoles, customRoleNames?: readonly string[]): string[] {
  return customRoleNames?.includes(held.role) ? additionalRoles(held) : [...new Set(held.roles)];
}
