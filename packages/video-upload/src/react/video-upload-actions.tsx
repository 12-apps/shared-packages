import { Button } from '@12-apps/ui/form/Button';
import { Icon } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';

import type { VideoUploadActionLabels } from './copy';
import type { VideoUploadState } from './use-video-upload';

export interface VideoUploadActionsProps {
  upload: VideoUploadState;
  labels: VideoUploadActionLabels;
  dataTestId?: string;
}

/** What a finger needs: no button here is shorter. */
const TAP = 44;

function Failure({ upload, labels, dataTestId }: VideoUploadActionsProps & { dataTestId: string }) {
  const { failure } = upload;
  if (!failure) return null;
  return (
    <>
      <Box direction="row" gap={0.75} align="start" role="alert">
        <Icon name="ErrorOutline" color="danger" size="sm" />
        <Text variant="body" color="danger" dataTestId={`${dataTestId}-message`}>
          {failure.message}
        </Text>
      </Box>
      <Box direction="row" gap={1}>
        {failure.retryable ? (
          <Button variant="outline" size="sm" minTapHeight={TAP} icon={<Icon name="Refresh" size="sm" />} onClick={upload.retry} dataTestId={`${dataTestId}-retry`}>
            {labels.retry}
          </Button>
        ) : null}
        <Button variant="text" size="sm" minTapHeight={TAP} onClick={upload.dismissFailure} dataTestId={`${dataTestId}-dismiss`}>
          {labels.dismiss}
        </Button>
      </Box>
    </>
  );
}

/** The one thing to do to a video that is going up, converting or ready. */
function Hold({ upload, labels, dataTestId }: VideoUploadActionsProps & { dataTestId: string }) {
  const { phase } = upload;
  if (phase === 'sending') {
    return (
      <Button variant="outline" size="sm" minTapHeight={TAP} icon={<Icon name="Close" size="sm" />} onClick={upload.abort} dataTestId={`${dataTestId}-cancel`}>
        {labels.cancel}
      </Button>
    );
  }
  if (phase === 'ready' || phase === 'converting') {
    return (
      <Button variant="outline" size="sm" minTapHeight={TAP} icon={<Icon name="Close" size="sm" />} onClick={upload.remove} dataTestId={`${dataTestId}-remove`}>
        {labels.remove}
      </Button>
    );
  }
  return null;
}

/**
 * What can be done to the video, as labelled buttons BELOW the row of tiles (nothing but its
 * marks sits on the picture): remove a ready or converting video (also while a message about it is shown), cancel a send,
 * and, when it failed, the reason in its own words with a retry when trying again can help. Nothing
 * renders for an empty tile with no failure. The host places it under its row.
 */
export function VideoUploadActions({ upload, labels, dataTestId = 'video-upload-actions' }: VideoUploadActionsProps) {
  if (upload.phase === 'empty' && !upload.failure) return null;
  return (
    <Box direction="column" gap={1} align="start" dataTestId={dataTestId}>
      {upload.failure ? <Failure upload={upload} labels={labels} dataTestId={dataTestId} /> : null}
      {upload.failure && upload.phase !== 'converting' ? null : <Hold upload={upload} labels={labels} dataTestId={dataTestId} />}
    </Box>
  );
}
