import type { MarketplaceWebCopy } from './copy';

/**
 * The pt-BR pack: the sentences the connections row rendered in its first host,
 * word for word. The filename is what exempts this file from the
 * copy-portability gate.
 */
export const PT_BR_MARKETPLACE_WEB_COPY: MarketplaceWebCopy = {
  connections: {
    title: 'Conexões',
    noneConnected: 'Escolha o aplicativo que você usa para começar a receber os pedidos dele.',
    connected: 'Conectado',
    notConnected: 'Não conectado',
    soon: 'Em breve',
    connect: 'Conectar',
    meta: (merchant, lastEvent) =>
      [merchant === null ? null : `Loja ${merchant.slice(0, 8)}`, lastEvent === null ? null : `última atualização recebida ${lastEvent}`]
        .filter((part): part is string => part !== null)
        .join(' · '),
    copyWebhook: 'Copiar endereço de integração',
    copied: 'Endereço de integração copiado.',
    menuOf: (name) => `Mais ações do ${name}`,
    edit: 'Editar conexão',
    reconnect: 'Reconectar',
    awaitsMerchant: (name) => `Falta escolher a loja do ${name}`,
    chooseMerchant: 'Escolher a loja',
    credentialsRefused: (name, action) =>
      `O ${name} recusou as credenciais desta conexão, e os pedidos dele não entram. Corrija em ⋮ › ${action}.`,
    disconnect: 'Desconectar',
    disconnected: (name) => `${name} desconectado. Os pedidos dele param de entrar.`,
    undo: 'Desfazer',
    failed: 'Não foi possível mudar a conexão. Nada mudou: tente de novo.',
    permission: 'Conectar e desconectar pedem a permissão de gerenciar marketplaces.',
  },
  when: ({ day, time, date }) => (day === 'today' ? `hoje, ${time}` : day === 'yesterday' ? `ontem, ${time}` : `${date}, ${time}`),
  dateLocale: 'pt-BR',
};
