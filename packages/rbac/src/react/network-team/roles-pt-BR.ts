import { PT_BR_ROLE_FORM_COPY } from '../role-form-pt-BR';
import type { NetworkRolesCopy } from './roles-copy';

/** The Papéis tab's pt-BR words, word for word from the approved prototype (FUT-8066). */
export const PT_BR_NETWORK_ROLES_COPY: NetworkRolesCopy = {
  create: 'Novo papel',
  loading: 'Carregando os papéis…',
  loadFailed: 'Não foi possível carregar os papéis.',
  retry: 'Tentar de novo',
  locked: {
    title: 'Disponível em outro plano',
    body: 'Crie papéis para a rede, para cada grupo e para uma loja só. Isso faz parte de outro plano.',
    action: 'Ver planos',
  },
  blocks: {
    management: { title: 'Só a gerência tem', hint: 'Para quem cuida da rede ou de um grupo.' },
    stores: { title: 'Todas as lojas têm', hint: 'Cada loja recebe estes papéis e não muda.' },
    store: { title: 'Só uma loja tem', hint: 'Criados para uma loja só.' },
  },
  row: {
    system: 'Sistema',
    custom: 'Personalizado',
    ofStore: (kind, store) => `${kind} · ${store}`,
    allPermissions: 'Todas as permissões',
    permissions: (count) => (count === 1 ? '1 permissão' : `${count} permissões`),
    people: (count) => {
      if (count === 0) return 'ninguém';
      return count === 1 ? '1 pessoa' : `${count} pessoas`;
    },
    summary: (permissions, people) => `${permissions} · ${people}`,
    edit: 'Editar',
    view: 'Ver',
  },
  panel: {
    newTitle: 'Novo papel',
    close: 'Fechar',
    namePlaceholder: 'Ex.: Supervisor',
    nameRequired: 'Dê um nome ao papel.',
    systemStores: 'Papel do sistema. Todas as lojas têm.',
    systemManagement: 'Papel do sistema. Só a gerência tem.',
    ownerLine: 'O Proprietário pode tudo.',
    levelTitle: 'Quem tem este papel',
    levels: {
      stores: { label: 'Todas as lojas', hint: 'A rede e os grupos também podem dar.' },
      management: {
        label: 'Só a gerência',
        hint: 'Existe na rede e nos grupos. As lojas não veem este papel.',
      },
      store: { label: 'Só uma loja', hint: 'As outras lojas não veem este papel.' },
    },
    whichStore: 'Qual loja',
    inUse: (names) =>
      names.length === 1
        ? `${names[0]} usa este papel fora daí. Troque o papel antes.`
        : `${names.join(', ')} usam este papel fora daí. Troque o papel antes.`,
    delete: 'Excluir',
    deleteConfirm: {
      title: 'Excluir este papel?',
      body: 'Ele sai da lista e não pode mais ser dado a ninguém.',
      confirm: 'Excluir',
      cancel: 'Voltar',
    },
    lostAnswer: 'A resposta não chegou. Confira a lista e tente de novo.',
  },
  form: {
    ...PT_BR_ROLE_FORM_COPY,
    selectionCount: (count) => `Permissões (${count})`,
    cancelAction: 'Fechar',
  },
  notices: { created: 'Papel criado', saved: 'Salvo', deleted: 'Papel excluído' },
};
