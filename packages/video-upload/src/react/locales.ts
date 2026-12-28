import { VIDEO_FAILURE_CAUSE_MESSAGES, VIDEO_UPLOAD_MESSAGES } from '../locales';
import type { VideoUploadMessageContext } from '../problems';
import type { VideoUploadActionLabels, VideoUploadLocale, WebVideoUploadMessages, WebOnlyMessages } from './copy';
import { EN_US_ACTION_LABELS, EN_US_WEB_ONLY_MESSAGES } from './en-US';
import { PT_BR_ACTION_LABELS, PT_BR_WEB_ONLY_MESSAGES } from './pt-BR';

const WEB_ONLY: Readonly<Record<VideoUploadLocale, WebOnlyMessages>> = {
  'pt-BR': PT_BR_WEB_ONLY_MESSAGES,
  'en-US': EN_US_WEB_ONLY_MESSAGES,
};

/**
 * Every sentence the browser half can show, in one language: the server's refusals
 * (with the host's limits in them), the conversion's causes, and the web-only ones.
 * `override` is the host's own words for any of them.
 */
export function webVideoUploadMessages(
  locale: VideoUploadLocale,
  context: VideoUploadMessageContext,
  override?: Partial<WebVideoUploadMessages>,
): WebVideoUploadMessages {
  return {
    ...VIDEO_UPLOAD_MESSAGES[locale](context),
    ...VIDEO_FAILURE_CAUSE_MESSAGES[locale](),
    ...WEB_ONLY[locale],
    ...override,
  };
}

const ACTIONS: Readonly<Record<VideoUploadLocale, VideoUploadActionLabels>> = {
  'pt-BR': PT_BR_ACTION_LABELS,
  'en-US': EN_US_ACTION_LABELS,
};

/** The package's own button words in one language. */
export function webVideoUploadActionLabels(locale: VideoUploadLocale): VideoUploadActionLabels {
  return ACTIONS[locale];
}
