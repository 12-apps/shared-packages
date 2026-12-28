import type { StyleProp, ViewStyle } from 'react-native';

import type { UploadProgressBaseProps } from './UploadProgress.base';

export { UPLOAD_STAGE_COUNT } from './UploadProgress.base';
export type { UploadProgressCopy, UploadProgressStage, UploadProgressValue } from './UploadProgress.base';

/** The native `UploadProgress`: the shared contract, plus the block's `style`. */
export interface UploadProgressProps extends UploadProgressBaseProps {
  style?: StyleProp<ViewStyle>;
}
