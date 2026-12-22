import { Button } from '@12-apps/ui/form/Button';
import { Icon } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';

import type { VideoUploadState } from './use-video-upload';

/** The host's words for the two buttons. */
export interface VideoUploadFailureLabels {
  /** "Try again". */
  retry: string;
  /** "Dismiss". Absent: no dismiss button. */
  dismiss?: string;
}

export interface VideoUploadFailureProps {
  upload: VideoUploadState;
  labels: VideoUploadFailureLabels;
  dataTestId?: string;
}

/**
 * Why the video did not go up or did not convert, in the sentence of its own reason, with a
 * retry when trying again can help. The host places it below the row of tiles: the sentence
 * does not fit a 96 px tile. Nothing renders while there is no failure.
 */
export function VideoUploadFailure({ upload, labels, dataTestId = 'video-upload-failure' }: VideoUploadFailureProps) {
  const { failure } = upload;
  if (!failure) return null;
  return (
    <Box direction="column" gap={1} dataTestId={dataTestId}>
      <Box direction="row" gap={0.75} align="start">
        <Icon name="ErrorOutline" color="danger" size="sm" />
        <Text variant="body" color="danger" dataTestId={`${dataTestId}-message`}>
          {failure.message}
        </Text>
      </Box>
      <Box direction="row" gap={1}>
        {failure.retryable ? (
          <Button variant="outline" size="sm" icon={<Icon name="Refresh" size="sm" />} onClick={upload.retry} dataTestId={`${dataTestId}-retry`}>
            {labels.retry}
          </Button>
        ) : null}
        {labels.dismiss ? (
          <Button variant="text" size="sm" onClick={upload.dismissFailure} dataTestId={`${dataTestId}-dismiss`}>
            {labels.dismiss}
          </Button>
        ) : null}
      </Box>
    </Box>
  );
}
