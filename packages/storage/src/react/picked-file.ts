import type { ImageProfile } from './image-profile';
import { optimizeImage } from './optimize-image';

/**
 * What a picked image IS on this build, and the four things done to it that
 * differ between a browser and a device: showing it before it is stored,
 * shrinking it, reading its bytes and handing them to the request.
 *
 * This is the BROWSER's: the picker hands over a `File`, which is already the
 * bytes, their size and their type. `./picked-file.native` is the device's,
 * where the picker hands over a `uri`. Everything else about an upload (the
 * request, the progress, the refusals) is one set of files that reads these.
 */

/** What the picker hands over. */
export type PickedImage = File;

/** A picked image whose bytes, size and type are known: what is checked and sent. */
export type ReadyImage = File;

/** What a device's picker needs from its host. A browser's needs nothing. */
export type DevicePicker = Record<never, never>;

/** What a device's shrinking needs from its host. A browser's needs nothing. */
export type DeviceShrink = Record<never, never>;

/** A browser says when the request's body is fully sent (`upload.onload`). */
export const UPLOAD_REPORTS_END = true;

/** A picked image on screen before it is stored, and how to let go of it. */
interface PickedPreview {
  url: string;
  release: () => void;
}

/** The host's picker, as the upload button takes it. */
export const pickerOf: (device: DevicePicker) => DevicePicker = () => ({});

/** The host's shrinking, as the upload hook takes it. */
export const shrinkOf: (device: DeviceShrink) => DeviceShrink = () => ({});

export function previewOf(file: PickedImage): PickedPreview {
  const url = URL.createObjectURL(file);
  return { url, release: () => URL.revokeObjectURL(url) };
}

/** Whether a shrinking step runs at all. A browser always tries its canvas. */
export const shrinks: (device: DeviceShrink) => boolean = () => true;

/** The shrunk image, ready to send; the original when shrinking cannot help. */
export function shrunk(file: PickedImage, config: { profile?: ImageProfile } & DeviceShrink): Promise<ReadyImage> {
  return optimizeImage(file, config.profile);
}

/** The image as picked, ready to send. */
export function unshrunk(file: PickedImage): ReadyImage | Promise<ReadyImage> {
  return file;
}

/** What the request sends. */
export function bodyOf(file: ReadyImage): Blob {
  return file;
}
