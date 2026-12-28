import { EN_US_ROLE_FORM_COPY } from '../role-form-en-US';
import type { NetworkRolesCopy } from './roles-copy';

/** The Papéis tab's en-US words. */
export const EN_US_NETWORK_ROLES_COPY: NetworkRolesCopy = {
  create: 'New role',
  loading: 'Loading the roles…',
  loadFailed: 'The roles could not be loaded.',
  retry: 'Try again',
  locked: {
    title: 'Available on another plan',
    body: 'Create roles for the network, for each group and for a single store. This is part of another plan.',
    action: 'See plans',
  },
  blocks: {
    management: { title: 'Management only', hint: 'For whoever runs the network or a group.' },
    stores: { title: 'Every store has', hint: 'Each store gets these roles and cannot change them.' },
    store: { title: 'One store only', hint: 'Made for a single store.' },
  },
  row: {
    system: 'System',
    custom: 'Custom',
    ofStore: (kind, store) => `${kind} · ${store}`,
    allPermissions: 'All permissions',
    permissions: (count) => (count === 1 ? '1 permission' : `${count} permissions`),
    people: (count) => {
      if (count === 0) return 'nobody';
      return count === 1 ? '1 person' : `${count} people`;
    },
    summary: (permissions, people) => `${permissions} · ${people}`,
    edit: 'Edit',
    view: 'View',
  },
  panel: {
    newTitle: 'New role',
    close: 'Close',
    namePlaceholder: 'E.g. Supervisor',
    nameRequired: 'Give the role a name.',
    systemStores: 'System role. Every store has it.',
    systemManagement: 'System role. Management only.',
    ownerLine: 'The owner can do everything.',
    levelTitle: 'Who has this role',
    levels: {
      stores: { label: 'Every store', hint: 'The network and the groups can give it too.' },
      management: {
        label: 'Management only',
        hint: 'Exists in the network and the groups. Stores do not see this role.',
      },
      store: { label: 'One store only', hint: 'The other stores do not see this role.' },
    },
    whichStore: 'Which store',
    inUse: (names) =>
      names.length === 1
        ? `${names[0]} uses this role outside of there. Change their role first.`
        : `${names.join(', ')} use this role outside of there. Change their role first.`,
    delete: 'Delete',
    deleteConfirm: {
      title: 'Delete this role?',
      body: 'It leaves the list and can no longer be given to anyone.',
      confirm: 'Delete',
      cancel: 'Back',
    },
    lostAnswer: 'The answer never came back. Check the list and try again.',
  },
  form: {
    ...EN_US_ROLE_FORM_COPY,
    selectionCount: (count) => `Permissions (${count})`,
    cancelAction: 'Close',
  },
  notices: { created: 'Role created', saved: 'Saved', deleted: 'Role deleted' },
};
