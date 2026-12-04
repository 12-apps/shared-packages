import type { PaymentsSettingsCopy } from './settings-copy';

/**
 * The pt-BR pack for the payments settings surface — a NAMED constant a host
 * passes by hand, never a default.
 *
 * The filename is what exempts this file from the copy-portability gate:
 * Portuguese may ship, it may not be silent. Every sentence is VERBATIM what
 * the screen used to render, so a host adopting it sees no change — what
 * changes is that the words are chosen in a diff.
 */
export const PT_BR_PAYMENTS_SETTINGS_COPY: PaymentsSettingsCopy = {
  status: {
    verified: 'VERIFICADO',
    unverified: 'NÃO VERIFICADO',
    connectionOk: 'CONEXÃO OK',
    detailsOk: 'DADOS OK',
    reconnectRequired: 'RECONECTAR',
    notConnected: 'Não conectado',
    threeStepsAhead: 'Este provedor só passa a receber vendas depois dos 3 passos abaixo.',
    connectAndVerifyFirst: 'Conecte e verifique o provedor antes de ativar as vendas.',
    checkDetailsFirst: 'Preencha e confira os dados antes de ativar as vendas.',
    receiving: {
      state: 'Recebendo vendas',
      sub: 'Sua loja está recebendo por este provedor.',
    },
    pausedByOwner: {
      state: 'Pausado',
      sub: 'Conexão pronta e pausada por você — nenhum pedido novo é cobrado aqui.',
    },
    pausedChip: 'Pausado',
    readyNotReceiving: {
      state: 'Ainda não está recebendo',
      sub: 'Tudo pronto — ligue a chave para começar a receber.',
    },
    certificateExpires: (iso) =>
      `O certificado de produção vence em ${new Date(iso).toLocaleDateString('pt-BR')}. ` +
      'Antes disso, gere um novo certificado e uma nova chave privada no portal do provedor e cole os dois na aba Produção — com o certificado vencido, o Pix por este provedor não funciona.',
    certificateExpired: (iso) =>
      `O certificado de produção venceu em ${new Date(iso).toLocaleDateString('pt-BR')}. ` +
      'Enquanto ele não for trocado, o Pix por este provedor não funciona. Gere um novo certificado e uma nova chave privada no portal do provedor e cole os dois na aba Produção.',
  },
  listBadge: {
    active: 'Ativo',
    connected: 'Conectado',
    reconnect: 'Reconectar',
    notConnected: 'Não conectado',
    testMode: 'Modo de teste',
  },
  environment: {
    production: 'Produção',
    sandbox: 'Sandbox',
    groupLabel: 'Ambiente desta conexão',
    productionMeaning: 'Produção — dinheiro real.',
    sandboxMeaning: 'Sandbox — ambiente de teste.',
    productionConsequence: 'Tudo o que você fizer aqui vale para as vendas da loja.',
    sandboxConsequence: 'Nenhum valor sai ou entra de verdade.',
    storeIsUsing: (environmentName) => ` Hoje a loja está usando ${environmentName}.`,
  },
  oauth: {
    connectAction: (displayName) => `Conectar com ${displayName}`,
    reconnectAction: 'Reconectar',
    removeAction: 'Remover conexão',
    invitation: (displayName) =>
      `Conecte sua conta ${displayName} autorizando o acesso no site do provedor. Nenhuma chave precisa ser copiada.`,
    roundTripNote: 'Você sai para o provedor e volta para cá — leva menos de um minuto.',
    connectedExplainer:
      'Sua conta está conectada. As cobranças são criadas em seu nome — nenhuma chave precisa ser copiada.',
    connectedNote: (displayName) =>
      `Conta ${displayName} conectada. Revogue quando quiser, aqui ou no painel do provedor.`,
    connectedAt: (when) => `Conectada em ${when}`,
    validUntil: (when) => `Autorização válida até ${when}`,
    expiredAt: (when) =>
      `A autorização expirou em ${when}. Reconecte para voltar a receber pagamentos.`,
    expiresAt: (when) =>
      `A autorização expira em ${when}. Se o aviso continuar, reconecte a conta.`,
    revoked: 'A autorização expirou ou foi revogada. Reconecte para voltar a receber pagamentos.',
    notAvailableHere: (displayName) =>
      `A conexão automática com ${displayName} não está disponível nesta instalação — ` +
      'o aplicativo de autorização não foi cadastrado. Para conectar agora, abra ' +
      '“Prefiro informar as credenciais manualmente” abaixo e cole as suas próprias chaves.',
    connectUnavailable:
      'Este provedor conecta por autorização, mas o botão de conexão não está disponível nesta ' +
      'instalação. Você ainda pode conectar informando as credenciais manualmente.',
    preferOAuth: 'Prefiro conectar por autorização',
    preferCredentials: 'Prefiro informar as credenciais manualmente',
    scopes: {
      read: 'Consultar pagamentos',
      create: 'Criar cobranças',
      refund: 'Estornar pagamentos',
      account: 'Consultar dados da conta',
    },
  },
  card: {
    accountHeading: (displayName) => `Conta ${displayName}`,
    accountLabel: 'Conta',
    connectionLabel: 'Conexão',
    authorizedAt: (displayName) => `Autorizada no ${displayName}`,
    environmentLabel: 'Ambiente',
    connectedAtLabel: 'Conectada em',
    sandboxWithNote: 'Sandbox (testes)',
    steps: {
      signIn: (displayName) =>
        `Entre na sua conta ${displayName} — dá para criar uma na hora, se ainda não tiver.`,
      authorize: 'Autorize o acesso na tela do provedor.',
      comeBack: 'Você volta para cá com a conta conectada.',
    },
    removeAction: 'Remover conexão',
    removeQuestion: (displayName) => `Remover a conexão com ${displayName}?`,
    removeConsequenceLive:
      'A loja para de receber na hora e fica sem provedor ativo — pedidos novos não conseguem ser pagos até você conectar outro.',
    removeConsequenceIdle: 'Esta conexão sai da loja. Você pode conectar de novo depois.',
    removeStopsChargingNow: 'Pedidos novos deixam de ser cobrados imediatamente.',
    removeRevokes: (displayName) =>
      `A autorização é revogada no ${displayName}. Sua conta e seu histórico continuam lá, intactos.`,
    removeKeepsSettled: (displayName) =>
      `Pagamentos já aprovados e estornos em andamento seguem normalmente pelo ${displayName}.`,
    removeRestartsSetup: 'Para reconectar, os passos recomeçam do zero.',
    pauseInstead: 'Só pausar o recebimento',
    cancel: 'Cancelar',
  },
  liveSandbox: {
    headerSub: 'Modo de teste: a loja não cobra clientes.',
    headerSubNextInLine: 'Modo de teste: este provedor não cobra clientes.',
    headerState: 'Não está recebendo vendas online',
    bandLead: 'Com a loja no ar, o Sandbox não oferece pagamento.',
    bandNobodyPays: 'Os clientes não conseguem pagar online.',
    bandNextInLine: 'Os clientes pagam pelo próximo provedor da fila.',
    bandAction: 'Conectar em Produção',
    toProductionQuestion: () => 'Remover a conexão de teste e conectar em Produção?',
    toProductionConsequence: (displayName) =>
      `A conexão Sandbox sai da loja e você vai ao ${displayName} conectar a conta de Produção.`,
    toProductionAfter: 'Depois de conectar, faça a cobrança de teste para ligar as vendas.',
    toProductionIrreversible: 'A conexão de teste não pode ser recuperada depois de removida.',
    toProductionConfirm: 'Remover e conectar em Produção',
  },
  credentials: {
    configuredKeepBlank: 'Configurado — deixe em branco para manter o valor atual.',
    advancedSuffix: ' · só para plataformas Connect',
    optionalSuffix: ' · opcional',
    probeAction: 'Testar conexão',
    reverifyWarning: (displayName) =>
      `Esta loja já está verificada. Trocar as credenciais **exige uma nova verificação** ` +
      `e a loja **para de receber** pelo ${displayName} até que ela termine.`,
    probeRunning: 'Testando a conexão…',
    probeSaveNote: 'Salvamos e testamos as chaves no provedor antes de seguir.',
    probeLocalRunning: 'Conferindo os dados…',
    probeLocalSaveNote: 'Conferimos os dados antes de salvar.',
    probeIncompleteNote: 'Guardamos o que você já preencheu. Complete os campos para testar.',
    probeIncompleteFreshNote: 'Complete os campos para testar.',
    probeFailed: (environmentName) =>
      `Não foi possível conectar em ${environmentName}. Confira as credenciais deste ambiente.`,
    checkPass: 'Verificado',
    checkFail: 'Corrigir',
    uncheckable: 'Não verificável',
    saveAndTest: 'Salvar e testar conexão',
    saveAndCheck: 'Salvar e conferir',
    save: 'Salvar',
    saveOnly: (fieldLabel) => `Salvar ${fieldLabel}`,
    changeAction: 'Alterar',
  },
  priority: {
    moveUp: (label) => `Mover ${label} para cima`,
    moveDown: (label) => `Mover ${label} para baixo`,
    saveFailed: 'Não foi possível salvar a ordem.',
    firstInChain: 'primeiro',
    orderHeading: 'Ordem de tentativa',
    chainExplainer: (firstProviderLabel) =>
      `O checkout tenta **${firstProviderLabel}** primeiro. Se uma cobrança falhar por motivo ` +
      'técnico, ele tenta o próximo da lista — mas só quando é possível comprovar que a ' +
      'tentativa anterior não gerou cobrança.',
    noneActive:
      'Nenhum provedor está ativo. O checkout não conseguirá cobrar até que você ative ao menos um.',
    retryDeclinedLabel: 'Tentar cartão **recusado** no próximo provedor',
    retryDeclinedOn:
      'Uma recusa sem motivo conhecido passa para o próximo da lista. Com motivo (sem saldo ou limite, cartão errado ou vencido, fraude, recusa do banco), a cobrança termina e o comprador vê o motivo. Pode aumentar custos e sinais de fraude.',
    retryDeclinedOff:
      'Padrão: uma recusa encerra a cobrança. Só falhas técnicas passam para o próximo.',
  },
  providerList: {
    heading: 'Escolha o provedor de pagamento',
    subheading: 'Selecione onde sua loja recebe — a configuração é feita sob medida para ele.',
  },
  confirmSave: {
    title: 'Confirme para onde vai o dinheiro',
    body: (fieldLabel) =>
      `Todo pagamento recebido por esta loja será depositado na conta desta ${fieldLabel}:`,
    fieldFallback: 'credencial',
    warning:
      'Um valor errado envia os pagamentos desta loja para outra pessoa, e não há como reverter.',
    cancelAction: 'Voltar e revisar',
    confirmAction: 'É essa, salvar',
  },
  setupGuide: {
    defaultConfirmLabel: 'Já habilitei o Checkout Integrado',
    confirmedByYou: 'Confirmado por você',
    reviewAction: 'Revisar',
    confirmPrompt: 'Confirme quando terminar do lado do provedor.',
    guideUnavailable: 'Não foi possível carregar o próximo passo.',
    retryGuide: 'Tentar de novo',
    copyValue: (fieldLabel) => `Copiar ${fieldLabel}`,
    copied: 'Copiado',
  },
  failures: {
    generic: (status) =>
      status === null
        ? 'Não foi possível enviar a solicitação. Verifique sua conexão e tente novamente.'
        : `Não foi possível concluir a operação (${status}). Tente novamente.`,
    byCode: {
      CredentialsError: 'As credenciais deste provedor estão faltando ou não valem mais. Reconecte-o.',
      InvalidCredentialsInputError: 'Há campos de credenciais faltando ou inválidos. Confira e salve de novo.',
      UnsupportedOperationError: 'Este provedor não permite essa ação.',
      UnknownProviderError: 'Este provedor de pagamento não está disponível.',
      ProviderRequestError: 'O provedor não aceitou a solicitação. Tente novamente em instantes.',
      ChargeDeclinedError: 'A cobrança foi recusada.',
      CustomerRequirementsError: 'Os dados do comprador estão incompletos para este provedor.',
      UnprovenProviderError: 'Conecte e verifique este provedor antes de ativar as vendas.',
      IrreversibleChainRemovalError: 'Este provedor ainda tem cobranças em andamento e não pode ser removido agora.',
      WebhookVerificationError: 'Não foi possível verificar a notificação do provedor.',
      StubModeRefusedError: 'O modo de teste está desligado para esta loja.',
      NoProviderSucceededError: 'Nenhum provedor de pagamento conseguiu concluir a cobrança.',
    },
  },
};
