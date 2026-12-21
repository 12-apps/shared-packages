import { megabytes } from '@12-apps/storage';

import type { VideoUploadMessageContext, VideoUploadMessages } from './problems';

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
