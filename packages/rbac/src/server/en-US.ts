import type { RbacMessages } from './context';
import type { RbacLevelMessages } from './levels';
import type { RbacNetworkMessages } from './network-team-port';
import type { TeamInvitedCopy } from './notifications';

/**
 * The en-US pack — a NAMED export a host passes by hand
 * (`messages: EN_US_RBAC_MESSAGES`), never a default. The filename is what
 * exempts this file from the copy-portability gate.
 *
 * The `governance` sentences stay deliberately non-specific about WHICH
 * permission or WHICH rule was violated, exactly as the Portuguese does. That
 * is a security property rather than a wording choice: a refusal that names the
 * missing grant tells a caller which one to go and acquire.
 */
export const EN_US_RBAC_MESSAGES: RbacMessages = {
  forbidden: 'You do not have permission for this action.',
  notAMember: 'That user is not part of the team.',
  memberNotFound: 'Member not found.',
  roleNotFound: 'Role not found.',
  duplicateRoleName: 'A role with that name already exists.',
  reservedRoleName: 'That name is reserved for a system role. Edit the system role instead.',
  lastOwner: 'At least one owner must remain.',
  onlyOwnerRemovesOwner: 'Only an owner can remove another owner.',
  ownerNotDisableable: 'An owner cannot be disabled.',
  templateNotEditable: 'This system role cannot be edited.',
  invalidEmail: 'Enter a valid e-mail address.',
  invalidBody: 'Invalid data',
  notFound: 'Not found.',
  invitesNotConfigured: 'Invitations are not configured.',
  inviteNotFound: 'This invitation changed or is no longer pending. The list was refreshed.',
  inviteNotSent: 'The invitation e-mail could not be sent. The previous link still works.',
  unauthenticated: 'Not authenticated.',
  baseRoleNotAssignable: 'This role cannot be set as the primary role.',
  governance: {
    escalation: 'You cannot grant a role holding permissions you do not have yourself.',
    scopeCeiling: 'This role cannot be assigned at this level of access.',
    separationOfDuties: 'This role breaks separation of duties and cannot be assigned.',
    ownerProtected: 'This role is protected and cannot be assigned here.',
    unknownRole: 'Unknown role.',
    fallback: 'This role could not be assigned.',
  },
};

/** The invite notice's phrasing and CTA — pass to `createTeamInvitedBlueprint`. */
export const EN_US_TEAM_INVITED_COPY: TeamInvitedCopy = {
  title: (payload) =>
    payload.status === 'added' ? 'You were added to the team' : 'Team invitation',
  body: (payload) =>
    payload.status === 'added'
      // No noun for the tenant — see the pt-BR pack.
      ? 'Your account now has access. Open the dashboard to get started.'
      : `We sent an invitation to ${payload.email}. Finish signing up to get access.`,
  link: () => '/admin',
};

/** The role-level refusals in en-US (FUT-8301); see `PT_BR_RBAC_LEVEL_MESSAGES`. */
export const EN_US_RBAC_LEVEL_MESSAGES: RbacLevelMessages = {
  heldOutside: (names) =>
    names.length === 1
      ? `${names[0]} uses this role outside it. Change their role first.`
      : `${names.join(', ')} use this role outside it. Change their role first.`,
  roleInUse: (names) =>
    names.length === 1
      ? `${names[0]} uses this role. Change their role first.`
      : `${names.join(', ')} use this role. Change their role first.`,
  networkRole: 'This role belongs to the network. Only the network changes it.',
  rootOnly: 'Only the network can create or change a role like this.',
  levelOwner: "A one-store role belongs to that store; the others, to the network.",
  invalidLevel: 'Choose who has this role.',
};

/** The network team's refusals in en-US (FUT-8305); see `PT_BR_RBAC_NETWORK_MESSAGES`. */
export const EN_US_RBAC_NETWORK_MESSAGES: RbacNetworkMessages = {
  roleMissingAtStores: (role) => `${role} does not exist at the stores. Choose another role.`,
  roleMissingHere: (role) => `${role} does not exist here. Choose another role.`,
  placeOutside: 'This place is not in the network.',
  placeNotReached: 'You do not manage the team of this place.',
  roleNotHeld: (role) => `${role} has permissions you do not hold here.`,
  ownerOnly: (role) => `Only an owner takes ${role} off.`,
  fromAbove: (name) => `${name} has access above this place. Only who manages it there can change it.`,
  memberDisabled: (name) => `${name} is disabled at this store. Turn them back on in the store's team.`,
  unknownPerson: 'Person not found.',
  grantAndRevoke: (role) => `${role} was both given and taken at the same place. Choose one.`,
  lastNetworkOwner: 'The network needs at least one owner.',
  saveRefused: 'Nothing was saved. Fix the marked items.',
  staleTeam: 'The team changed while you were saving. Nothing was saved: reload and try again.',
};
