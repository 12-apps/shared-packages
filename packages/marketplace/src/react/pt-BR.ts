import type { MarketplaceWebCopy } from './copy';

/**
 * The pt-BR pack: the sentences the connections row and the order's
 * marketplace facts rendered in their first host, word for word. The filename
 * is what exempts this file from the copy-portability gate.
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
  order: {
    reason: (marketplace) => `Motivo no ${marketplace}`,
    asksMarketplace: (marketplace) => `Pedimos o cancelamento ao ${marketplace}. O pedido só é cancelado quando o ${marketplace} confirmar.`,
    notConfirmed: (marketplace) => `O ${marketplace} não recebeu o aceite. Aceite no app do ${marketplace}.`,
    itemMissingReason: 'Item em falta',
    openIn: (marketplace) => `Abrir no ${marketplace}`,
    cancelPending: (marketplace) => `Cancelamento pendente no ${marketplace}`,
    listCancelling: (marketplace) => `Cancelando no ${marketplace}…`,
    listCancelFailed: (marketplace) => `Cancelar no ${marketplace}`,
    soldAs: (marketplace, name) => `No ${marketplace}: ${name}`,
    cancelButtonBusy: 'Cancelando…',
    onlyHere: 'Cancelar só aqui',
    onlyHereTitle: 'Cancelar só aqui?',
    onlyHerePin: (marketplace) => `O pedido é cancelado só aqui; nada é pedido ao ${marketplace}.`,
    onlyHereSentence: (marketplace) => `O pedido passa a Cancelado aqui e os itens voltam para o estoque. Nada é pedido ao ${marketplace}.`,
    onlyHereWarning: (marketplace, code) =>
      `O ${marketplace} não fica sabendo: ele ainda pode cobrar o cliente e mandar o pedido. Se puder, cancele ${code === null ? 'o pedido' : `o pedido ${code}`} também no app do ${marketplace}.`,
    paidOn: (marketplace) => `Pago no ${marketplace}`,
    tenders: {
      CASH: 'Dinheiro',
      CREDIT: 'Cartão de crédito',
      DEBIT: 'Cartão de débito',
      PIX: 'Pix',
      MEAL_VOUCHER: 'Cartão refeição',
      FOOD_VOUCHER: 'Cartão alimentação',
    },
    facts: {
      note: 'Observação do cliente',
      cutlery: (needed) => (needed ? 'Talheres: enviar' : 'Talheres: não enviar'),
      locator: (code) => `Localizador: ${code}`,
      handoverCode: (code) => `Código de coleta: ${code}`,
      pickupCode: (code) => `Código de retirada: ${code}`,
    },
  },
  when: ({ day, time, date }) => (day === 'today' ? `hoje, ${time}` : day === 'yesterday' ? `ontem, ${time}` : `${date}, ${time}`),
  dateLocale: 'pt-BR',
};
