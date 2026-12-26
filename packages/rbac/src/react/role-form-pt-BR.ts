import type { RoleFormCopy } from './copy';

/**
 * The role form's pt-BR words, a pack of their own: the network's Papéis tab
 * reads them from the portable entry, which must not reach the rest of the
 * pt-BR pack (its e-mail message comes from `@12-apps/forms-core`, FUT-8315).
 * `PT_BR_RBAC_WEB_COPY.roleForm` is this same object.
 */
export const PT_BR_ROLE_FORM_COPY: RoleFormCopy = {
  nameLabel: 'Nome do papel',
  descriptionPlaceholder: 'Descrição (opcional)',
  descriptionLabel: 'Descrição',
  selectionCount: (count) => `Permissões (${count} selecionada${count === 1 ? '' : 's'})`,
  kinds: { class: 'classe', instance: 'instância' },
  cancelAction: 'Cancelar',
  saveAction: 'Salvar',
  createAction: 'Criar papel',
};
