/**
 * `@12-apps/storage/react` — the browser half.
 *
 * One factory, {@link createWebStorage}. Everything else exported here is a part
 * of it that a host may legitimately want on its own: the hook for a bespoke
 * affordance, the re-encode for a form that shrinks a file before doing something
 * else with it, and the failure vocabulary for a host rendering its own messages.
 *
 * There is deliberately no export that uploads anywhere but this package's own
 * endpoint on the app's own origin.
 */

export {
  createWebStorage,
  type WebStorage,
  type WebStorageConfig,
} from './create-web-storage';

export { ImageField, type BoundImageFieldProps, type ImageFieldProps } from './image-field';

/**
 * What a picked image is in this build, and what the device's host gives: a
 * browser gives nothing, a React Native app its picker and, if it has one,
 * its photo shrinking.
 */
export type { DevicePicker, DeviceShrink, PickedImage, ShrinkImage } from './device';

export {
  useUpload,
  type UploadOptions,
  type UploadDriver,
  type UploadState,
  type UseUploadConfig,
} from './use-upload';

export {
  PREPARING_FRACTION_CAP,
  REENCODE_BYTES_PER_MS,
  resetMeasuredUploadRate,
  type UploadProgress,
  type UploadStage,
} from './upload-progress';

export {
  CATALOG_IMAGE_PROFILE,
  optimizeImage,
  resetWebpSupportProbe,
  scaledSize,
  webpName,
  type ImageProfile,
} from './optimize-image';

export {
  rejectFileUpfront,
  transportFailure,
  uploadFailure,
  type WebStorageMessageContext,
  type WebStorageMessages,
} from './failures';
export { PT_BR_DEVICE_STORAGE_MESSAGES, PT_BR_WEB_STORAGE_MESSAGES } from './pt-BR';
export { EN_US_DEVICE_STORAGE_MESSAGES, EN_US_WEB_STORAGE_MESSAGES } from './en-US';
export { DEVICE_STORAGE_MESSAGES, WEB_STORAGE_MESSAGES } from './locales';
