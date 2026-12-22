import { megabytes } from '@12-apps/storage';

import type {
  VideoFailureCauseMessages,
  VideoUploadMessageContext,
  VideoUploadMessages,
} from './problems';

/**
 * The en-US pack: a NAMED factory a host passes by hand
 * (`messages: EN_US_VIDEO_UPLOAD_MESSAGES`), never a default. The limits are
 * interpolated for the reason the pt-BR pack gives.
 */
export function EN_US_VIDEO_UPLOAD_MESSAGES(context: VideoUploadMessageContext): VideoUploadMessages {
  const size = megabytes(context.maxBytes, 'en-US');
  return {
    not_a_video: 'That file is not a video. Send an MP4, MOV or WebM.',
    too_large: `That video is larger than the ${size} limit.`,
    too_long: `That video is longer than ${context.maxSeconds} seconds. Send a shorter one.`,
    too_many_videos: `You already have ${context.maxPerScope} videos, the limit. Remove one to add another.`,
    conversion_failed: 'That video could not be converted. The file may be corrupted; try another.',
    source_unreachable: 'The uploaded video could not be read right now. Try again in a moment.',
    source_not_https: 'Give the complete link to the video, starting with https:// and with no user or password.',
    source_not_public: 'That link points to a private address. Use a public link to the video.',
    source_redirect_refused:
      'That link redirects to an address that is not public or not https. Use the direct link to the video.',
    source_timeout: 'That link took too long to deliver the video. Try again or send the file.',
    source_unavailable: 'The video could not be downloaded from that link. Check the address and try again.',
  };
}

/**
 * The sentences for a failure's `cause` (a `conversion_failed` the converter explained). Beside
 * the pack above, never inside it: a host's own pack keeps the type it had.
 */
export function EN_US_VIDEO_FAILURE_CAUSE_MESSAGES(): VideoFailureCauseMessages {
  return {
    resolution_too_high:
      "That video's resolution is larger than we can convert (above 4K, such as 8K). Record or export it at 4K or lower and send it again.",
    format_unsupported:
      'We cannot read the format of that video (such as ProRes). Export it as an MP4 (H.264) and send it again.',
  };
}
