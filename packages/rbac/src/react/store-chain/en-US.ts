import { EN_US_NETWORK_TEAM_COPY } from '../network-team/en-US';
import { EN_US_NETWORK_ROLES_COPY } from '../network-team/roles-en-US';

import type { StoreChainCopy } from './copy';

export const EN_US_STORE_CHAIN_COPY: StoreChainCopy = {
  search: EN_US_NETWORK_TEAM_COPY.search,
  nobodyFound: EN_US_NETWORK_TEAM_COPY.nobodyFound,
  ownSection: 'From the store',
  chainSection: 'From the network',
  chainHint: 'They work here through a network access. Only the network changes it.',
  root: EN_US_NETWORK_TEAM_COPY.root,
  group: (name) => `All of ${name}`,
  access: EN_US_NETWORK_TEAM_COPY.chip,
  onlyHere: (store) => `The access counts only at ${store}.`,
  othersUnchanged: 'What the person has in other stores does not change.',
  loading: EN_US_NETWORK_TEAM_COPY.loading,
  loadFailed: 'The network accesses could not be loaded.',
  retry: EN_US_NETWORK_TEAM_COPY.retry,
  locked: { body: "The network's plan does not include showing who works here through the network.", action: 'See plans' },
  roles: {
    ownBlock: (store) => `Only at ${store}`,
    chainHint: 'The same in every store. Only the network changes them.',
    onlyInStore: (store) => `This role exists only at ${store}.`,
    askContact: (contact, store) =>
      `This role belongs to the network. To change it, talk to ${contact}, or create a role only for ${store}.`,
    base: EN_US_NETWORK_ROLES_COPY,
  },
};
