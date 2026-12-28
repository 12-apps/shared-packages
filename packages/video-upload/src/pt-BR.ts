import { megabytes } from '@12-apps/storage';

import type {
  VideoFailureCauseMessages,
  VideoUploadMessageContext,
  VideoUploadMessages,
} from './problems';

/**
 * The pt-BR pack: a NAMED factory a host passes by hand
 * (`messages: PT_BR_VIDEO_UPLOAD_MESSAGES`), never a default. The filename is
 * what exempts it from the copy-portability gate. The limits are interpolated,
 * so a host that raises one cannot end up with a sentence naming the old number.
 */
export function PT_BR_VIDEO_UPLOAD_MESSAGES(context: VideoUploadMessageContext): VideoUploadMessages {
  const size = megabytes(context.maxBytes, 'pt-BR');
  return {
    not_a_video: 'Esse arquivo não é um vídeo. Envie um MP4, MOV ou WebM.',
    too_large: `O vídeo é maior que o limite de ${size}.`,
    too_long: `O vídeo passa de ${context.maxSeconds} segundos. Envie um vídeo mais curto.`,
    too_many_videos: `Você já tem ${context.maxPerScope} vídeos, o limite. Remova um para enviar outro.`,
    conversion_failed:
      'Não foi possível converter esse vídeo. O arquivo pode estar corrompido; tente outro.',
    source_unreachable: 'Não foi possível ler o vídeo enviado agora. Tente novamente em instantes.',
    source_not_https: 'Informe o link completo do vídeo, começando com https:// e sem usuário nem senha.',
    source_not_public: 'Esse link aponta para um endereço privado. Use um link público do vídeo.',
    source_redirect_refused:
      'Esse link redireciona para um endereço que não é público ou não é https. Use o link direto do vídeo.',
    source_timeout: 'O link demorou demais para entregar o vídeo. Tente novamente ou envie o arquivo.',
    source_unavailable: 'Não foi possível baixar o vídeo desse link. Confira o endereço e tente novamente.',
  };
}

/**
 * The sentences for a failure's `cause` (a `conversion_failed` the converter explained). Beside
 * the pack above, never inside it: a host's own pack keeps the type it had.
 */
export function PT_BR_VIDEO_FAILURE_CAUSE_MESSAGES(): VideoFailureCauseMessages {
  return {
    resolution_too_high:
      'A resolução desse vídeo é maior que a que conseguimos converter (acima de 4K, como 8K). Grave ou exporte em 4K ou menos e envie de novo.',
    format_unsupported:
      'Não conseguimos ler o formato desse vídeo (como ProRes). Exporte em MP4 (H.264) e envie de novo.',
  };
}
