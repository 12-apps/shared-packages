import { PT_BR_CATEGORY_SELECT_COPY } from '@12-apps/ui/pt-BR';

import type { NetworkTeamCopy } from './copy';

/** The Equipe da rede screen's pt-BR words, word for word from the approved prototype (FUT-8066). */
export const PT_BR_NETWORK_TEAM_COPY: NetworkTeamCopy = {
  title: 'Equipe da rede',
  tabs: { people: 'Pessoas', roles: 'Papéis', ariaLabel: 'Seções da equipe da rede' },
  closeTabLabel: 'Fechar aba',
  inviteAction: 'Convidar pessoa',
  search: 'Buscar pessoa',
  allPlaces: 'Unidades: todas',
  placePicker: {
    ...PT_BR_CATEGORY_SELECT_COPY,
    purpose: 'As unidades da rede: a rede, seus grupos e suas lojas.',
    placeholderSingle: 'Unidades: todas',
    placeholderMulti: 'Unidades',
    createCategory: 'Criar unidade',
    emptyTitle: 'Nenhuma unidade ainda',
    search: {
      ...PT_BR_CATEGORY_SELECT_COPY.search,
      placeholderSingle: 'Buscar unidade…',
      placeholderMulti: 'Buscar unidade',
    },
    footer: { ...PT_BR_CATEGORY_SELECT_COPY.footer, singleHint: 'Escolha uma unidade' },
  },
  view: { byPerson: 'Por pessoa', byPlace: 'Por unidade', ariaLabel: 'Ver a equipe' },
  root: 'Toda a rede',
  edit: 'Editar',
  moreChips: (count) => `+${count}`,
  chip: (place, roles) => `${place} · ${roles}`,
  nobodyFound: 'Ninguém encontrado.',
  loading: 'Carregando a equipe…',
  loadFailed: 'Não foi possível carregar a equipe.',
  retry: 'Tentar de novo',
  noNetwork: 'Esta loja não faz parte de uma rede.',
  locked: {
    title: 'Disponível em outro plano',
    body: 'Dê a cada pessoa acesso só às lojas e aos grupos da rede em que ela trabalha. Isso faz parte de outro plano.',
    action: 'Ver planos',
  },
  invite: {
    sent: (date) => `Convite enviado em ${date}`,
    expired: (date) => `Convite vencido em ${date}`,
    showMore: (count) => (count === 1 ? 'Ver mais 1 convite' : `Ver mais ${count} convites`),
    showLess: 'Ver menos',
  },
  block: {
    people: (count) => {
      if (count === 0) return 'Ninguém só daqui';
      return count === 1 ? '1 pessoa' : `${count} pessoas`;
    },
    fromAbove: (count, names, more) => ` · mais ${count} de cima: ${names.join(', ')}${more ? '…' : ''}`,
  },
  panel: {
    close: 'Fechar',
    inviteTitle: 'Convidar pessoa',
    email: 'E-mail',
    emailPlaceholder: 'nome@exemplo.com',
    scope: 'Cada acesso vale na unidade escolhida e em tudo abaixo dela.',
    where: 'Onde',
    roles: 'Papéis',
    managementRoles: 'Só da gerência',
    storesRoles: 'Das lojas, valem em todas as daqui',
    storeRoles: 'Papéis',
    ownStoreRoles: (store) => `Só da ${store}`,
    roleGoneAtStores: (role) => `${role} não existe nas lojas. Escolha outro papel.`,
    roleGoneHere: (role) => `${role} não existe aqui. Escolha outro papel.`,
    addAccess: '+ Outro acesso',
    removeAccess: 'Tirar este acesso',
    rootNote:
      'Dados em toda a rede, Proprietário e Administrador também cuidam das lojas da rede, do cardápio da rede e da cobrança.',
    lockedNote: 'Fora das unidades que você gerencia: só quem gerencia lá muda este acesso.',
    save: 'Salvar',
    send: 'Enviar convite',
    resend: 'Reenviar convite',
    cancelInvite: 'Cancelar convite',
    lostAnswer: 'A resposta não chegou: a conexão caiu. Confira a lista antes de tentar de novo.',
    alreadyInvited: 'Este e-mail já tem um convite na lista.',
    refusedTitle: 'Não foi salvo',
    lostTitle: 'Não sabemos se foi salvo',
  },
  notices: {
    saved: 'Salvo',
    inviteSent: 'Convite enviado',
    inviteResent: 'Convite reenviado',
    inviteCancelled: 'Convite cancelado',
  },
};
