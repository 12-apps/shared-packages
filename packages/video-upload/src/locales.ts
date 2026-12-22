import { EN_US_VIDEO_FAILURE_CAUSE_MESSAGES, EN_US_VIDEO_UPLOAD_MESSAGES } from './en-US';
import type { VideoFailureCauseMessagePack, VideoUploadMessagePack } from './problems';
import { PT_BR_VIDEO_FAILURE_CAUSE_MESSAGES, PT_BR_VIDEO_UPLOAD_MESSAGES } from './pt-BR';

/**
 * Both languages, keyed by tag: what a host hands to `@12-apps/i18n`'s
 * `localeCopy` when the reader's language belongs to the request rather than to
 * the deployment. The pack holds factories, so the host's limits go in after
 * the language is chosen:
 *
 * ```ts
 * const messages = localeCopy(VIDEO_UPLOAD_MESSAGES)({ locale })(core.limits);
 * ```
 *
 * `LocalePack` is mirrored rather than imported, so the package stays usable in
 * a repository that has never heard of `@12-apps/i18n`.
 */
type LocalePack<T> = { readonly 'pt-BR': T; readonly 'en-US': T };

export const VIDEO_UPLOAD_MESSAGES = {
  'pt-BR': PT_BR_VIDEO_UPLOAD_MESSAGES,
  'en-US': EN_US_VIDEO_UPLOAD_MESSAGES,
} as const satisfies LocalePack<VideoUploadMessagePack>;

/** The cause sentences in both languages, keyed the same way and used the same way. */
export const VIDEO_FAILURE_CAUSE_MESSAGES = {
  'pt-BR': PT_BR_VIDEO_FAILURE_CAUSE_MESSAGES,
  'en-US': EN_US_VIDEO_FAILURE_CAUSE_MESSAGES,
} as const satisfies LocalePack<VideoFailureCauseMessagePack>;
