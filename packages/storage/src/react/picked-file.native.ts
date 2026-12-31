import type { PickedFile, PickFiles } from '@12-apps/ui/form/UploadButton';

import type { ImageProfile } from './image-profile';
import { optimizeImage, type ShrinkImage } from './optimize-image';

/**
 * What a picked image IS on a device, and the four things done to it that
 * differ from a browser: showing it before it is stored, shrinking it, reading
 * its bytes and handing them to the request.
 *
 * A device's picker hands over a `uri`, a name and, when the system knows
 * them, a type and a size. The bytes are read from the `uri` once, right
 * before the checks, so a refusal names the size that would really be sent.
 * `./picked-file` is the browser's. Everything else about an upload (the
 * request, the progress, the refusals) is one set of files that reads these.
 */

/** What the picker hands over. */
export type PickedImage = PickedFile;

/** A picked image whose bytes, size and type are known: what is checked and sent. */
export interface ReadyImage {
  /** The type the picker named, else the one the bytes were read with; `''` when neither is known. */
  type: string;
  size: number;
  body: Blob;
}

/** What a device's picker needs from its host. */
export interface DevicePicker {
  /**
   * Opens the device's photo library or camera and answers with what was
   * picked; `null` when the person closed it (see `@12-apps/ui/form/UploadButton`).
   */
  pickFiles: PickFiles;
}

/** What a device's shrinking needs from its host. */
export interface DeviceShrink {
  /**
   * Shrinks a picked photo before it is sent. Optional: with none, or when it
   * fails, the photo goes up as it was picked.
   */
  shrinkImage?: ShrinkImage;
}

/**
 * A device's request reports the bytes sent and never that the body ended
 * (React Native fires `progress` on `upload`, and no `load`), so the last byte
 * reported is the end.
 */
export const UPLOAD_REPORTS_END = false;

/** A picked image on screen before it is stored, and how to let go of it. */
interface PickedPreview {
  url: string;
  release: () => void;
}

/** The host's picker, as the upload button takes it. */
export function pickerOf(device: DevicePicker): DevicePicker {
  return { pickFiles: device.pickFiles };
}

/** The host's shrinking, as the upload hook takes it. */
export function shrinkOf(device: DeviceShrink): DeviceShrink {
  return { shrinkImage: device.shrinkImage };
}

/** The `uri` is the picture already; nothing was made that has to be let go. */
export function previewOf(file: PickedImage): PickedPreview {
  return { url: file.uri, release: () => undefined };
}

/** Whether a shrinking step runs at all: only when the host gave one. */
export function shrinks(device: DeviceShrink): boolean {
  return device.shrinkImage !== undefined;
}

/** The bytes at the file's `uri`; rejects when the device cannot read them. */
async function read(file: PickedImage): Promise<ReadyImage> {
  const response = await fetch(file.uri);
  const body = await response.blob();
  return { type: file.type ?? body.type, size: body.size, body };
}

/** The shrunk image, ready to send; the original when shrinking cannot help. */
export async function shrunk(file: PickedImage, config: { profile?: ImageProfile } & DeviceShrink): Promise<ReadyImage> {
  return read(await optimizeImage(file, config.profile, config.shrinkImage));
}

/** The image as picked, ready to send. */
export function unshrunk(file: PickedImage): ReadyImage | Promise<ReadyImage> {
  return read(file);
}

/** What the request sends. */
export function bodyOf(file: ReadyImage): Blob {
  return file.body;
}
