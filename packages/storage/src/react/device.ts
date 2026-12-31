import type { UploadButtonProps } from '@12-apps/ui/form/UploadButton';

import type { ImageProfile } from './image-profile';

/**
 * What differs between a browser and a device, as TYPES, read from the upload
 * button of `@12-apps/ui` this build resolved: a browser's button hands over a
 * `File` and opens the browser's own dialog; a device's hands over a picked
 * file with a `uri` and needs the host's picker.
 *
 * One file for both builds, so a host reads the same names whichever build it
 * resolves. What is DONE with a picked image is `./picked-file`, which has a
 * twin per build.
 */

/** What the picker hands over: a `File` in a browser, a picked file with a `uri` on a device. */
export type PickedImage = Parameters<UploadButtonProps['onSelect']>[0];

/** A picked image whose bytes, size and type are known: what is checked and sent. */
export interface ReadyImage {
  /** The type the picker named, else the one the bytes were read with; `''` when neither is known. */
  type: string;
  size: number;
  body: Blob;
}

/** A picked image on screen before it is stored, and how to let go of it. */
export interface PickedPreview {
  url: string;
  release: () => void;
}

/**
 * What a device's picker needs from its host: `pickFiles`, which opens the
 * device's photo library or camera and answers with what was picked (`null`
 * when the person closed it; see `@12-apps/ui/form/UploadButton`). A browser's
 * needs nothing, and this is empty there.
 */
export type DevicePicker = Pick<UploadButtonProps, Extract<keyof UploadButtonProps, 'pickFiles'>>;

/** The host's shrinking: a smaller file for `profile`, at a `uri` of its own. */
export type ShrinkImage = (file: PickedImage, profile: ImageProfile) => Promise<PickedImage>;

/**
 * What a device's shrinking needs from its host: `shrinkImage`, optional. With
 * none, or when it fails, the photo goes up as it was picked. A browser shrinks
 * on its own canvas, and this is empty there.
 */
export type DeviceShrink = 'pickFiles' extends keyof UploadButtonProps
  ? { shrinkImage?: ShrinkImage }
  : Record<never, never>;
