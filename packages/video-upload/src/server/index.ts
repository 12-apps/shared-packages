/**
 * `@12-apps/video-upload/server`: the backend half.
 *
 * One factory, {@link createApiVideoUpload}, and the ports a host configures it
 * with: the routes, the conversion job's body and the reclaim. Beside it,
 * {@link createFfmpegTranscoder}, the shipped conversion. Nothing here reads the
 * environment or keeps state.
 */

export { createApiVideoUpload, type ApiVideoUpload } from './create-api-video-upload';

export { createFfmpegTranscoder, type FfmpegTranscoderConfig } from './ffmpeg/create-ffmpeg-transcoder';

export type {
  ApiVideoUploadConfig,
  EnqueueVideoJob,
  TranscodeInput,
  TranscodeResult,
  VideoJob,
  VideoRecord,
  VideoRecords,
  VideoSettlement,
  VideoSourceFetch,
  VideoTranscoder,
  VideoUploadActor,
  VideoUploadLogContext,
  VideoUploadLogger,
} from './ports';

export type { VideoReclaim } from './reclaim';

export type {
  VideoUploadRoute,
  VideoUploadRouteContext,
  VideoUploadRouteResponse,
} from './routes';
