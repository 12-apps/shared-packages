import { EN_US_CATEGORY_SELECT_COPY } from '@12-apps/ui/en-US';

import type { NetworkTeamCopy } from './copy';

/** The network team screen's en-US words. */
export const EN_US_NETWORK_TEAM_COPY: NetworkTeamCopy = {
  title: 'Network team',
  tabs: { people: 'People', roles: 'Roles', ariaLabel: 'Network team sections' },
  closeTabLabel: 'Close tab',
  inviteAction: 'Invite person',
  search: 'Search people',
  allPlaces: 'Places: all',
  placePicker: {
    ...EN_US_CATEGORY_SELECT_COPY,
    purpose: "The network's places: the network, its groups and its stores.",
    placeholderSingle: 'Places: all',
    placeholderMulti: 'Places',
    createCategory: 'Create place',
    emptyTitle: 'No places yet',
    search: {
      ...EN_US_CATEGORY_SELECT_COPY.search,
      placeholderSingle: 'Search places…',
      placeholderMulti: 'Search places',
    },
    footer: { ...EN_US_CATEGORY_SELECT_COPY.footer, singleHint: 'Pick a place' },
  },
  view: { byPerson: 'By person', byPlace: 'By place', ariaLabel: 'View the team' },
  root: 'Whole network',
  edit: 'Edit',
  moreChips: (count) => `+${count}`,
  chip: (place, roles) => `${place} · ${roles}`,
  nobodyFound: 'Nobody found.',
  loading: 'Loading the team…',
  loadFailed: 'The team could not be loaded.',
  retry: 'Try again',
  noNetwork: 'This store is not part of a network.',
  locked: {
    title: 'Available on another plan',
    body: "Give each person access only to the network's stores and groups they work at. This is part of another plan.",
    action: 'See plans',
  },
  invite: {
    sent: (date) => `Invite sent on ${date}`,
    expired: (date) => `Invite expired on ${date}`,
    showMore: (count) => (count === 1 ? 'Show 1 more invite' : `Show ${count} more invites`),
    showLess: 'Show less',
  },
  block: {
    people: (count) => {
      if (count === 0) return 'Nobody from here only';
      return count === 1 ? '1 person' : `${count} people`;
    },
    fromAbove: (count, names, more) => ` · plus ${count} from above: ${names.join(', ')}${more ? '…' : ''}`,
  },
  panel: {
    close: 'Close',
    inviteTitle: 'Invite person',
    email: 'Email',
    emailPlaceholder: 'name@example.com',
    scope: 'Each access holds at the chosen place and everything below it.',
    where: 'Where',
    roles: 'Roles',
    managementRoles: 'Management only',
    storesRoles: 'Store roles, valid in every store here',
    storeRoles: 'Roles',
    ownStoreRoles: (store) => `${store} only`,
    roleGoneAtStores: (role) => `${role} does not exist in stores. Choose another role.`,
    roleGoneHere: (role) => `${role} does not exist here. Choose another role.`,
    addAccess: '+ Another access',
    removeAccess: 'Remove this access',
    rootNote:
      'Given across the whole network, Owner and Administrator also look after the network’s stores, the network’s menu and billing.',
    lockedNote: 'Outside the places you manage: only who manages there changes this access.',
    save: 'Save',
    send: 'Send invite',
    resend: 'Resend invite',
    cancelInvite: 'Cancel invite',
    lostAnswer: 'The answer never came back: the connection dropped. Check the list before trying again.',
    alreadyInvited: 'This e-mail already has an invite in the list.',
    refusedTitle: 'Not saved',
    lostTitle: "We don't know if it was saved",
  },
  notices: {
    saved: 'Saved',
    inviteSent: 'Invite sent',
    inviteResent: 'Invite resent',
    inviteCancelled: 'Invite cancelled',
  },
};
