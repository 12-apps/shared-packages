import { megabytesOf, type VideoUploadMessageContext, type VideoUploadMessages } from './problems';

/**
 * The en-US pack: a NAMED factory a host passes by hand
 * (`messages: EN_US_VIDEO_UPLOAD_MESSAGES`), never a default. The limits are
 * interpolated for the reason the pt-BR pack gives.
 */
export function EN_US_VIDEO_UPLOAD_MESSAGES(context: VideoUploadMessageContext): VideoUploadMessages {
  const size = new Intl.NumberFormat('en-US').format(megabytesOf(context.maxBytes));
  return {
    not_a_video: 'That file is not a video. Send an MP4, MOV or WebM.',
    too_large: `That video is larger than the ${size} MB limit.`,
    too_long: `That video is longer than ${context.maxSeconds} seconds. Send a shorter one.`,
    too_many_videos: `You already have ${context.maxPerScope} videos, the limit. Remove one to add another.`,
    conversion_failed: 'That video could not be converted. The file may be corrupted; try another.',
    source_unreachable: 'The uploaded video could not be read right now. Try again in a moment.',
  };
}
