import type { UploadButtonBaseProps } from './UploadButton.base';

export type { UploadButtonState } from './UploadButton.base';

/** The web `UploadButton`'s props: the shared contract over a DOM `File`. */
export interface UploadButtonProps extends UploadButtonBaseProps<globalThis.File> {
  /** Additional CSS classes */
  className?: string;
}
