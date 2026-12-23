import type { UploadProgressBaseProps } from './UploadProgress.base';

export { UPLOAD_STAGE_COUNT } from './UploadProgress.base';
export type { UploadProgressCopy, UploadProgressStage, UploadProgressValue } from './UploadProgress.base';

/** The web `UploadProgress`'s props: the shared contract, nothing MUI adds. */
export type UploadProgressProps = UploadProgressBaseProps;
