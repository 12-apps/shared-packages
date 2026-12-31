import type { DevicePicker, DeviceShrink, PickedImage, PickedPreview, ReadyImage } from './device';
import type { ImageProfile } from './image-profile';
import { optimizeImage } from './optimize-image';

/**
 * What is done with a picked image on a device: showing it before it is
 * stored, shrinking it and reading its bytes.
 *
 * A device's picker hands over a `uri`, a name and, when the system knows
 * them, a type and a size. The bytes are read from the `uri` once, right
 * before the checks, so a refusal names the size that would really be sent.
 * `./picked-file` is the browser's, with the same names and types
 * (`./device`). Everything else about an upload (the request, the progress,
 * the refusals) is one set of files that reads these.
 */

/**
 * A device's request reports the bytes sent and never that the body ended
 * (React Native fires `progress` on `upload`, and no `load`), so the last byte
 * reported is the end.
 */
export const UPLOAD_REPORTS_END: boolean = false;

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

/**
 * The shrunk image, ready to send; the original when shrinking cannot help:
 * the host gave none, it failed, what it made cannot be read, or what it made
 * is not smaller (a small photo re-encoded can come out larger). The same
 * rule as the browser's canvas.
 */
export async function shrunk(file: PickedImage, config: { profile?: ImageProfile } & DeviceShrink): Promise<ReadyImage> {
  const smaller = await optimizeImage(file, config.profile, config.shrinkImage);
  if (smaller === file) return read(file);
  const [original, candidate] = await Promise.all([read(file), read(smaller).catch(() => null)]);
  return candidate && candidate.size < original.size ? candidate : original;
}

/** The image as picked, ready to send. */
export function unshrunk(file: PickedImage): ReadyImage | Promise<ReadyImage> {
  return read(file);
}
