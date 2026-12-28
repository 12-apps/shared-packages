import type { StyleProp, ViewStyle } from 'react-native';

import type { UploadButtonBaseProps } from './UploadButton.base';
import type { TestIdProps } from '../../../platform/test-id';

export type { UploadButtonState } from './UploadButton.base';

/** A file as a device hands it over: where it is, not its bytes. */
export interface PickedFile {
  /** Where the file is (`file://…`, `content://…`), for the host's upload to read. */
  uri: string;
  name: string;
  /** Its MIME type, where the picker knows it. */
  type?: string;
  /** In bytes, where the picker knows it. Without it `maxSizeMB` cannot judge the file; `validate` still sees it. */
  size?: number;
}

/** What the button asks the host's picker for: the props of the same names. */
export interface PickFilesRequest {
  accept?: string;
  multiple: boolean;
  capture?: 'user' | 'environment';
}

/**
 * Opens the device's picker and answers with the files, or with nothing when
 * the person backs out. A refusal (a permission, say) rejects: an `Error`'s
 * message is shown under the button, anything else as `copy.uploadFailed`.
 *
 * It must always settle: the button opens one picker at a time, and stays
 * waiting for this one until it does.
 */
export type PickFiles = (request: PickFilesRequest) => Promise<readonly PickedFile[] | null | undefined>;

/**
 * The native `UploadButton`: the web's contract over a {@link PickedFile}.
 *
 * `pickFiles` is REQUIRED. React Native has no file dialog of its own and this
 * package ships no picker, so the host passes the one it already installed.
 */
export interface UploadButtonProps extends UploadButtonBaseProps<PickedFile>, TestIdProps {
  pickFiles: PickFiles;
  /** The button's own style, or the drop area's. */
  style?: StyleProp<ViewStyle>;
}
