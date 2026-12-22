import { useState } from 'react';

import { Chip } from '@12-apps/ui/data-display/Chip';
import { Image } from '@12-apps/ui/data-display/Image';
import { Progress } from '@12-apps/ui/data-display/Progress';
import { Button } from '@12-apps/ui/form/Button';
import { FilePicker } from '@12-apps/ui/form/FilePicker';
import { Icon } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { RowButton } from '@12-apps/ui/layout/RowButton';
import { Text } from '@12-apps/ui/typography/Text';

import type { VideoUploadState } from './use-video-upload';

/** The words the tile shows. Every one is the host's: the package has no product word. */
export interface VideoUploadTileLabels {
  /** The empty tile's first line ("Video"). Also its accessible name. */
  add: string;
  /** The empty tile's second line ("for the TV"). */
  addHint?: string;
  /** Said while the bytes go up ("Sending"). */
  sending: string;
  /** Said while the server converts ("Converting"). */
  converting: string;
  /** The ready chip ("TV only"). Absent: no chip. */
  ready?: string;
  /** The failed tile's one word ("Failed"). The reason is `VideoUploadFailure`'s. */
  failed: string;
  /** The offline tile's one word ("No connection"). */
  offline: string;
  /** The accessible name of the remove button ("Remove the video"). */
  remove: string;
}

export interface VideoUploadTileProps {
  upload: VideoUploadState;
  labels: VideoUploadTileLabels;
  /**
   * What pressing the empty (or failed) tile does. Absent: it opens the file picker.
   * A host that opens a menu from the tile passes it, and calls `upload.openPicker()`
   * from the menu's item.
   */
  onAdd?: () => void;
  dataTestId?: string;
}

/** One size in every state: a row of these never jumps. */
export const TILE_WIDTH = 96;
export const TILE_HEIGHT = 72;

/** "0:20", "1:05", "62:10": minutes and zero-padded seconds, never a fraction. */
export function formatDuration(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function Poster({ url, dataTestId }: { url: string; dataTestId: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (broken === url) return null;
  return (
    <Box position="absolute" inset={0}>
      <Image
        src={url}
        alt=""
        width={TILE_WIDTH}
        height={TILE_HEIGHT}
        fit="cover"
        onError={() => setBroken(url)}
        dataTestId={dataTestId}
      />
    </Box>
  );
}

/**
 * The tile of one video, 96 by 72, in the state of `upload.phase`: empty, sending (with the
 * bar), converting, ready (the poster, a play mark and the length), failed and offline. The
 * reason a video failed is NOT here (it does not fit 72 px): it is `VideoUploadFailure`,
 * which the host places below its row.
 */
export function VideoUploadTile({ upload, labels, onAdd, dataTestId = 'video-upload-tile' }: VideoUploadTileProps) {
  const { phase } = upload;
  const pressable = phase === 'empty' || phase === 'failed' || phase === 'offline';
  const removable = phase === 'sending' || phase === 'converting' || phase === 'ready';
  const add = onAdd ?? upload.openPicker;

  let body;
  if (pressable) {
    const first = phase === 'empty' ? labels.add : phase === 'failed' ? labels.failed : labels.offline;
    body = (
      <RowButton
        aria-label={phase === 'empty' ? labels.add : `${first}. ${labels.add}`}
        onClick={add}
        width={TILE_WIDTH}
        height={TILE_HEIGHT}
        radius="md"
        bordered
        bg={phase === 'empty' ? 'default' : 'sunken'}
        direction="column"
        align="center"
        justify="center"
        gap={0.5}
        dataTestId={`${dataTestId}-press`}
      >
        <Icon name={phase === 'empty' ? 'Add' : phase === 'failed' ? 'ErrorOutline' : 'Warning'} color={phase === 'empty' ? 'primary' : phase === 'failed' ? 'danger' : 'warning'} />
        <Text variant="caption" weight="bold" color={phase === 'empty' ? 'primary' : phase === 'failed' ? 'danger' : 'warning'} align="center" lines={1}>
          {first}
        </Text>
        {phase === 'empty' && labels.addHint ? (
          <Text variant="caption" size={11} color="secondary" align="center" lines={1}>
            {labels.addHint}
          </Text>
        ) : null}
      </RowButton>
    );
  } else {
    const ready = phase === 'ready';
    body = (
      <Box
        position="relative"
        width={TILE_WIDTH}
        height={TILE_HEIGHT}
        radius="md"
        bordered
        bg="sunken"
        overflow="hidden"
        dataTestId={`${dataTestId}-${phase}`}
      >
        {ready && upload.posterUrl ? <Poster url={upload.posterUrl} dataTestId={`${dataTestId}-poster`} /> : null}
        {ready ? (
          <Box position="absolute" inset={0} align="center" justify="center">
            <Box width={28} height={28} radius="full" bg="paper" align="center" justify="center">
              <Icon name="PlayArrow" size="sm" color="inherit" />
            </Box>
          </Box>
        ) : phase === 'sending' ? (
          <Box position="absolute" inset={0} align="center" justify="center" px={0.75}>
            <Text variant="caption" weight="bold" color="secondary" align="center" lines={1}>
              {labels.sending}
            </Text>
          </Box>
        ) : null}
        {ready && labels.ready ? (
          <Box position="absolute" top={4} left={4}>
            <Chip label={labels.ready} size="xs" variant="filled" weight="bold" color="primary" />
          </Box>
        ) : null}
        {phase === 'converting' ? (
          <Box position="absolute" inset={0} align="center" justify="center">
            <Text variant="caption" weight="bold" color="warning" align="center" lines={1}>
              {labels.converting}
            </Text>
          </Box>
        ) : null}
        {ready && upload.asset?.durationSeconds ? (
          <Box position="absolute" right={4} bottom={4} bg="inverse" radius="sm" px={0.5}>
            <Text variant="caption" ink="inverse" size={11} weight="bold" tabularNums>
              {formatDuration(upload.asset.durationSeconds)}
            </Text>
          </Box>
        ) : null}
        {!ready ? (
          <Box position="absolute" left={0} right={0} bottom={0}>
            <Progress
              variant="linear"
              size="sm"
              color={phase === 'sending' ? 'primary' : 'warning'}
              {...(phase === 'sending' && upload.progress !== null ? { value: Math.round(upload.progress * 100) } : {})}
              dataTestId={`${dataTestId}-progress`}
            />
          </Box>
        ) : null}
      </Box>
    );
  }

  return (
    <Box position="relative" width={TILE_WIDTH} height={TILE_HEIGHT} dataTestId={dataTestId}>
      {body}
      {removable ? (
        <Box position="absolute" top={-12} right={-12} zIndex={1}>
          <Button
            variant="solid"
            color="neutral"
            size="sm"
            minTapHeight={40}
            icon={<Icon name="Close" size="sm" />}
            aria-label={labels.remove}
            onClick={upload.remove}
            dataTestId={`${dataTestId}-remove`}
          />
        </Box>
      ) : null}
      <FilePicker ref={upload.pickerRef} accept={upload.accept} onFiles={(files) => files[0] && upload.pick(files[0])} />
    </Box>
  );
}
