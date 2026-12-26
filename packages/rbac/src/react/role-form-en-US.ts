import type { RoleFormCopy } from './copy';

/**
 * The role form's en-US words, a pack of their own: the network's Papéis tab
 * reads them from the portable entry, which must not reach the rest of the
 * en-US pack (its e-mail message comes from `@12-apps/forms-core`, FUT-8315).
 * `EN_US_RBAC_WEB_COPY.roleForm` is this same object.
 */
export const EN_US_ROLE_FORM_COPY: RoleFormCopy = {
  nameLabel: 'Role name',
  descriptionPlaceholder: 'Description (optional)',
  descriptionLabel: 'Description',
  // The pt-BR pack inflects "selecionada/selecionadas" on the count; English
  // does not inflect here at all. Each locale owning its own rule is exactly
  // why these are functions — a shared template would force one of them to
  // carry a branch it does not need, or drop one the other does.
  selectionCount: (count) => `Permissions (${count} selected)`,
  kinds: { class: 'class', instance: 'instance' },
  cancelAction: 'Cancel',
  saveAction: 'Save',
  createAction: 'Create role',
};
