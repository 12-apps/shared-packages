import type { VideoUploadActionLabels, WebOnlyMessages } from './copy';

/** The sentences only the browser half writes, in pt-BR. The server's refusals come from the root pack. */
export const PT_BR_WEB_ONLY_MESSAGES: WebOnlyMessages = {
  network_lost: 'A conexão caiu durante o envio. Confira a internet e tente de novo.',
  offline: 'Sem conexão com a internet. Assim que ela voltar, tente de novo.',
  session_expired: 'Sua sessão terminou. Entre de novo e tente outra vez.',
  unavailable: 'Não conseguimos falar com o servidor agora. Tente de novo em instantes.',
  unreadable_file: 'Não foi possível ler esse arquivo. Escolha o vídeo de novo.',
  video_gone: 'Esse vídeo não existe mais no servidor. Feche e escolha outro.',
  status_unreachable:
    'Não conseguimos confirmar a conversão agora. O vídeo segue no servidor e continua sendo convertido; tentamos de novo sozinhos.',
  conversion_slow: 'A conversão está demorando mais do que de costume. Você pode perguntar de novo daqui a pouco.',
};

/** The package's own button words, in pt-BR. */
export const PT_BR_ACTION_LABELS: VideoUploadActionLabels = {
  remove: 'Remover vídeo',
  cancel: 'Cancelar envio',
  retry: 'Tentar de novo',
  dismiss: 'Fechar',
};
