/**
 * `@12-apps/video-upload`: video uploads for any host.
 *
 * The root entry is the isomorphic core: the format allowlist read from the
 * bytes, the limits every host must state, the object-key grammar with its
 * tenant scope, the processing lifecycle, the refusal taxonomy and the wire
 * schemas. `createVideoUploadCore(config)` binds them to one host's config;
 * the server half (the upload route, the conversion) and the browser half are
 * built on that same object, so they cannot disagree about what an upload is.
 */

export { createVideoUploadCore } from './core';
export type {
  VideoUploadCandidate,
  VideoUploadCheck,
  VideoUploadCore,
  VideoUploadCoreConfig,
} from './core';

export {
  ACCEPTED_VIDEO_CONTENT_TYPES,
  VIDEO_CONTENT_TYPES,
  VIDEO_SNIFF_BYTES,
  sniffVideo,
  type SniffedVideo,
  type VideoContainer,
} from './formats';

export { VideoUploadConfigError, defineVideoLimits, type VideoLimits } from './limits';

export {
  isLegalVideoKeyPrefix,
  mintVideoKeys,
  parseVideoKey,
  parseVideoKeyInScope,
  posterKeyOf,
  stagingKeyOf,
  type MintVideoKeyInput,
  type MintedVideoKeys,
  type VideoKey,
  type VideoKeyMember,
} from './keys';

export {
  VIDEO_STATUSES,
  uploadAcceptedSchema,
  uploadFromUrlSchema,
  videoKeySchema,
  videoStateSchema,
  videoStatusReadSchema,
  type UploadAccepted,
  type UploadFromUrl,
  type VideoState,
  type VideoStatus,
  type VideoStatusRead,
} from './lifecycle';

export { VIDEO_UPLOAD_PATHS, videoStatusPath } from './paths';

export {
  VIDEO_FAILURE_CAUSES,
  VIDEO_FAILURE_REASONS,
  VIDEO_UPLOAD_PROBLEMS,
  VIDEO_UPLOAD_PROBLEM_STATUS,
  VideoUploadProblemError,
  isVideoUploadProblem,
  type VideoFailureCause,
  type VideoFailureCauseMessagePack,
  type VideoFailureCauseMessages,
  type VideoFailureReason,
  type VideoUploadMessageContext,
  type VideoUploadMessagePack,
  type VideoUploadMessages,
  type VideoUploadProblem,
} from './problems';

export { PT_BR_VIDEO_FAILURE_CAUSE_MESSAGES, PT_BR_VIDEO_UPLOAD_MESSAGES } from './pt-BR';
export { EN_US_VIDEO_FAILURE_CAUSE_MESSAGES, EN_US_VIDEO_UPLOAD_MESSAGES } from './en-US';
export { VIDEO_FAILURE_CAUSE_MESSAGES, VIDEO_UPLOAD_MESSAGES } from './locales';
