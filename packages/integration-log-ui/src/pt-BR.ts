import type { IntegrationDiagnosticsMessages } from './messages';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** "há 3 min", "há 2 h": the prototype's relative times. */
function ago(elapsedMs: number): string {
  if (elapsedMs < MINUTE) return 'agora';
  if (elapsedMs < HOUR) return `há ${Math.floor(elapsedMs / MINUTE)} min`;
  return `há ${Math.floor(elapsedMs / HOUR)} h`;
}

const ERROR_CLASSES: Readonly<Record<string, string>> = {
  http_4xx_auth: 'HTTP 4xx · autenticação',
  http_4xx: 'HTTP 4xx',
  http_5xx: 'HTTP 5xx',
  timeout: 'Timeout',
  network: 'Erro de rede',
};

/**
 * The pt-BR pack: the strings of the approved prototype (FUT-571, option A).
 * The filename is what exempts this file from the copy-portability gate:
 * Portuguese may ship, it may not be silent.
 */
export const PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES: IntegrationDiagnosticsMessages = {
  title: 'Integrações · falhas',
  copyForSupport: 'Copiar p/ suporte',
  copied: 'Copiado',
  copyFailed: 'Não foi possível copiar',

  windowLabel: 'Janela de tempo',
  windowOption: (hours) => `${hours} h`,
  tenantFilterLabel: 'Loja',
  allTenants: 'Todas as lojas',
  integrationFilterLabel: 'Integração',
  allIntegrations: 'Todas as integrações',

  loading: 'Carregando…',
  loadFailed: 'Não foi possível carregar as falhas.',
  retry: 'Tentar novamente',
  loadMore: 'Carregar mais',
  empty: (hours) => (hours === 1 ? 'Nenhuma falha na última 1 h' : `Nenhuma falha nas últimas ${hours} h`),
  widenWindow: (hours) => `Ver ${hours} h`,

  failureCount: (count) => `${count}×`,
  ago,
  errorClass: (errorClass) =>
    errorClass === null ? 'Sem erro estruturado' : (ERROR_CLASSES[errorClass] ?? errorClass),

  back: '‹ Falhas',
  tabsLabel: 'Detalhe da tentativa',
  tabExchange: 'Requisição e resposta',
  tabTimeline: 'Linha do tempo',
  requestSent: 'Requisição enviada (redigida)',
  responseReceived: 'Resposta recebida',
  requestReceived: 'Requisição recebida (redigida)',
  responseSent: 'Resposta enviada',
  noBody: 'Sem corpo registrado (somente metadados)',
  noResponse: 'Sem resposta',
  httpStatus: (status) => `HTTP ${status}`,
  durationMs: (ms) => `${ms} ms`,
  time: (at) => at.toLocaleTimeString('pt-BR', { hour12: false }),
  attemptNumber: (attempt) => `tentativa ${attempt}`,
  outcome: { ok: 'ok', failure: 'falha', timeout: 'timeout', refused: 'recusado' },
  refusedInbound:
    'Webhook recusado por nós: a entrega não passou na verificação. Não é uma chamada do provedor.',
  attemptLoadFailed: 'Não foi possível carregar a tentativa.',
  attemptMissing: 'As tentativas deste grupo não estão mais disponíveis.',
  groupAttempts: (listed, total) => (listed === total ? `${listed} tentativas` : `${listed} de ${total} tentativas`),
  groupAttemptsLabel: 'Tentativas deste grupo',
  groupAttemptsTruncated: (listed) => `Mostrando as ${listed} mais recentes.`,
  groupAttemptsUnread: 'As tentativas deste grupo estão além das 500 mais recentes desta operação. Escolha uma janela menor.',

  correlationLabel: 'Correlação',
  noCorrelation: 'Esta tentativa não tem ids de correlação.',
  timelineLoadFailed: 'Não foi possível carregar a linha do tempo.',
  timelineEmpty: 'Nenhuma tentativa para este id.',
};
