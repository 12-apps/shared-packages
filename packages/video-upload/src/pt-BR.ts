import { megabytesOf, type VideoUploadMessageContext, type VideoUploadMessages } from './problems';

/**
 * The pt-BR pack: a NAMED factory a host passes by hand
 * (`messages: PT_BR_VIDEO_UPLOAD_MESSAGES`), never a default. The filename is
 * what exempts it from the copy-portability gate. The limits are interpolated,
 * so a host that raises one cannot end up with a sentence naming the old number.
 */
export function PT_BR_VIDEO_UPLOAD_MESSAGES(context: VideoUploadMessageContext): VideoUploadMessages {
  const size = new Intl.NumberFormat('pt-BR').format(megabytesOf(context.maxBytes));
  return {
    not_a_video: 'Esse arquivo não é um vídeo. Envie um MP4, MOV ou WebM.',
    too_large: `O vídeo é maior que o limite de ${size} MB.`,
    too_long: `O vídeo passa de ${context.maxSeconds} segundos. Envie um vídeo mais curto.`,
    too_many_videos: `Você já tem ${context.maxPerScope} vídeos, o limite. Remova um para enviar outro.`,
    conversion_failed:
      'Não foi possível converter esse vídeo. O arquivo pode estar corrompido; tente outro.',
    source_unreachable: 'Não foi possível ler o vídeo enviado agora. Tente novamente em instantes.',
  };
}
