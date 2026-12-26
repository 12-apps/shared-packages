import { PT_BR_NETWORK_TEAM_COPY } from '../network-team/pt-BR';
import { PT_BR_NETWORK_ROLES_COPY } from '../network-team/roles-pt-BR';

import type { StoreChainCopy } from './copy';

/** The locked "Da rede" note; also the fallback for a host pack that has none. */
export const PT_BR_STORE_CHAIN_LOCKED: NonNullable<StoreChainCopy['locked']> = {
  body: 'O plano da rede não inclui mostrar aqui quem trabalha pela rede.',
  action: 'Ver planos',
};

/** Word for word from the approved prototype (FUT-8066). */
export const PT_BR_STORE_CHAIN_COPY: StoreChainCopy = {
  search: PT_BR_NETWORK_TEAM_COPY.search,
  nobodyFound: PT_BR_NETWORK_TEAM_COPY.nobodyFound,
  ownSection: 'Da loja',
  chainSection: 'Da rede',
  chainHint: 'Trabalham aqui por um acesso da rede. Só a rede muda.',
  root: PT_BR_NETWORK_TEAM_COPY.root,
  group: (name) => `${name} inteira`,
  access: PT_BR_NETWORK_TEAM_COPY.chip,
  onlyHere: (store) => `O acesso vale só na ${store}.`,
  othersUnchanged: 'O que a pessoa tem em outras lojas não muda.',
  loading: PT_BR_NETWORK_TEAM_COPY.loading,
  loadFailed: 'Não foi possível carregar os acessos da rede.',
  retry: PT_BR_NETWORK_TEAM_COPY.retry,
  locked: PT_BR_STORE_CHAIN_LOCKED,
  roles: {
    ownBlock: (store) => `Só da ${store}`,
    chainHint: 'Iguais em todas as lojas. Só a rede muda.',
    onlyInStore: (store) => `Este papel só existe na ${store}.`,
    askContact: (contact, store) =>
      `Este papel é da rede. Para mudar, fale com ${contact}, ou crie um papel só da ${store}.`,
    base: PT_BR_NETWORK_ROLES_COPY,
  },
};
