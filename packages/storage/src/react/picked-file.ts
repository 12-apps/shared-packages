import type { DevicePicker, DeviceShrink, PickedImage, PickedPreview, ReadyImage } from './device';
import type { ImageProfile } from './image-profile';
import { optimizeImage } from './optimize-image';

/**
 * What is done with a picked image that differs between a browser and a
 * device: showing it before it is stored, shrinking it and reading its bytes.
 *
 * This is the BROWSER's: the picker hands over a `File`, which is already the
 * bytes, their size and their type. `./picked-file.native` is the device's,
 * where the picker hands over a `uri`. Both export the same names with the
 * same types (`./device`); everything else about an upload (the request, the
 * progress, the refusals) is one set of files that reads these.
 */

/** A browser says when the request's body is fully sent (`upload.onload`). */
export const UPLOAD_REPORTS_END: boolean = true;

/**
 * The `File` a browser's picker handed over.
 *
 * The check is for a React Native host's type check, which reads this file
 * (it follows no `.native` suffix) with the device's picked type: it is what
 * says a `File` comes out. In a browser nothing else ever comes in.
 */
function fileOf(file: PickedImage): File {
  if (file instanceof File) return file;
  throw new TypeError('@12-apps/storage/react: the browser build was handed a picked file that is not a File');
}

const readyOf = (file: File): ReadyImage => ({ type: file.type, size: file.size, body: file });

/** The host's picker, as the upload button takes it. A browser's button needs none. */
export function pickerOf(device: DevicePicker): DevicePicker {
  // Nothing of `device` is read here: a browser has its own dialog.
  void device;
  return {} as DevicePicker;
}

/** The host's shrinking, as the upload hook takes it. A browser shrinks on its own canvas. */
export function shrinkOf(device: DeviceShrink): DeviceShrink {
  void device;
  return {};
}

export function previewOf(file: PickedImage): PickedPreview {
  const url = URL.createObjectURL(fileOf(file));
  return { url, release: () => URL.revokeObjectURL(url) };
}

/** Whether a shrinking step runs at all. A browser always tries its canvas. */
export function shrinks(device: DeviceShrink): boolean {
  void device;
  return true;
}

/** The shrunk image, ready to send; the original when shrinking cannot help. */
export async function shrunk(file: PickedImage, config: { profile?: ImageProfile } & DeviceShrink): Promise<ReadyImage> {
  return readyOf(await optimizeImage(fileOf(file), config.profile));
}

/** The image as picked, ready to send. */
export function unshrunk(file: PickedImage): ReadyImage | Promise<ReadyImage> {
  return readyOf(fileOf(file));
}
