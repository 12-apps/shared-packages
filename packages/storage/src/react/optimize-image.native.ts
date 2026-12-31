import type { PickedFile } from '@12-apps/ui/form/UploadButton';

import { CATALOG_IMAGE_PROFILE, scaledSize, webpName, type ImageProfile } from './image-profile';

export { CATALOG_IMAGE_PROFILE, scaledSize, webpName, type ImageProfile };

/**
 * Shrink a picked image BEFORE it is uploaded, on a device.
 *
 * A device has no canvas, and which module can resize a photo there is the
 * host's choice (its image picker, an image manipulator, a native module), so
 * the shrinking is a function the HOST gives. With none the picked file goes up
 * as it is, which is what the browser does too when its canvas cannot help.
 */

/** The host's shrinking: a smaller file for `profile`, at a `uri` of its own. */
export type ShrinkImage = (file: PickedFile, profile: ImageProfile) => Promise<PickedFile>;

/**
 * A smaller version of `file`, or `file` itself when the host gave no
 * shrinking or its shrinking failed.
 *
 * Never throws and never rejects, as the browser's never does: shrinking is an
 * improvement, never a new way for an upload to fail.
 */
export async function optimizeImage(
  file: PickedFile,
  profile: ImageProfile = CATALOG_IMAGE_PROFILE,
  shrinkImage?: ShrinkImage,
): Promise<PickedFile> {
  if (!shrinkImage) return file;
  try {
    return await shrinkImage(file, profile);
  } catch {
    return file;
  }
}

/** The browser caches a probe of its canvas; a device has none to reset. */
export function resetWebpSupportProbe(): void {
  // Nothing is cached here.
}
