import { useState } from 'react';

import { Image } from '@12-apps/ui/data-display/Image';
import { Progress } from '@12-apps/ui/data-display/Progress';
import { FilePicker } from '@12-apps/ui/form/FilePicker';
import { Icon } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { RowButton } from '@12-apps/ui/layout/RowButton';
import { Text } from '@12-apps/ui/typography/Text';

import type { VideoPhase, VideoUploadState } from './use-video-upload';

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
  /** The failed tile's one word ("Failed"). The reason is `VideoUploadActions`'s. */
  failed: string;
  /** The offline tile's one word ("No connection"). */
  offline: string;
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

type PressPhase = 'empty' | 'failed' | 'offline';

/** The icon and colour of each tile that can be pressed. */
const PRESS_LOOK = {
  empty: { icon: 'Add', color: 'primary' },
  failed: { icon: 'ErrorOutline', color: 'danger' },
  offline: { icon: 'Warning', color: 'warning' },
} as const;

function isPressPhase(phase: VideoPhase): phase is PressPhase {
  return phase === 'empty' || phase === 'failed' || phase === 'offline';
}

/** The tile that asks for a file: empty, or failed and offline (a press opens the picker). */
function PressTile({
  phase,
  labels,
  onPress,
  dataTestId,
}: {
  phase: PressPhase;
  labels: VideoUploadTileLabels;
  onPress: () => void;
  dataTestId: string;
}) {
  const { icon, color } = PRESS_LOOK[phase];
  // Warning's own ink does not reach 4.5:1 on the tile's ground by day: the word is neutral, the icon keeps the colour.
  const wordColor = phase === 'offline' ? 'secondary' : color;
  const first = { empty: labels.add, failed: labels.failed, offline: labels.offline }[phase];
  return (
    <RowButton
      aria-label={phase === 'empty' ? labels.add : `${first}. ${labels.add}`}
      onClick={onPress}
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
      <Icon name={icon} color={color} />
      <Text variant="caption" weight="bold" color={wordColor} ink="onTint" fade={false} align="center" lines={1}>
        {first}
      </Text>
      {phase === 'empty' && labels.addHint ? (
        <Text variant="caption" size={11} color="secondary" ink="onTint" fade={false} align="center" lines={1}>
          {labels.addHint}
        </Text>
      ) : null}
    </RowButton>
  );
}

/** One short word in the middle of the tile. */
function Word({ children }: { children: string }) {
  return (
    <Box position="absolute" inset={0} align="center" justify="center" px={0.75}>
      <Text variant="caption" weight="bold" color="secondary" ink="onTint" fade={false} align="center" lines={1}>
        {children}
      </Text>
    </Box>
  );
}

/** What lies over a ready tile: the play mark, the chip and the length. */
function ReadyOverlay({ upload, labels, dataTestId }: { upload: VideoUploadState; labels: VideoUploadTileLabels; dataTestId: string }) {
  const seconds = upload.asset?.durationSeconds;
  return (
    <>
      {upload.posterUrl ? <Poster url={upload.posterUrl} dataTestId={`${dataTestId}-poster`} /> : null}
      <Box position="absolute" top={12} left={0} right={0} bottom={0} align="center" justify="center">
        <Box width={24} height={24} radius="full" bg="paper" bordered align="center" justify="center">
          <Icon name="PlayArrow" size="sm" color="inherit" />
        </Box>
      </Box>
      {labels.ready ? (
        <Box position="absolute" top={4} left={4} bg="inverse-opaque" radius="sm" px={0.5}>
          <Text variant="caption" ink="inverse" size={11} weight="bold">
            {labels.ready}
          </Text>
        </Box>
      ) : null}
      {seconds ? (
        <Box position="absolute" right={4} bottom={4} bg="inverse-opaque" radius="sm" px={0.5}>
          <Text variant="caption" ink="inverse" size={11} weight="bold" tabularNums>
            {formatDuration(seconds)}
          </Text>
        </Box>
      ) : null}
    </>
  );
}

/** The bar along the foot of a tile that is sending (with its value) or converting (running). */
function Bar({ upload, labels, dataTestId }: { upload: VideoUploadState; labels: VideoUploadTileLabels; dataTestId: string }) {
  const sending = upload.phase === 'sending';
  const value = sending && upload.progress !== null ? { value: Math.round(upload.progress * 100) } : {};
  return (
    <Box position="absolute" left={0} right={0} bottom={0}>
      <Progress variant="linear" size="sm" color={sending ? 'primary' : 'warning'} aria-label={sending ? labels.sending : labels.converting} {...value} dataTestId={`${dataTestId}-progress`} />
    </Box>
  );
}

/** The tile that holds a video: sending, converting or ready. */
function VideoBody({ upload, labels, dataTestId }: { upload: VideoUploadState; labels: VideoUploadTileLabels; dataTestId: string }) {
  const { phase } = upload;
  return (
    <Box position="relative" width={TILE_WIDTH} height={TILE_HEIGHT} radius="md" bordered bg="sunken" overflow="hidden" dataTestId={`${dataTestId}-${phase}`}>
      {phase === 'ready' ? <ReadyOverlay upload={upload} labels={labels} dataTestId={dataTestId} /> : null}
      {phase === 'sending' ? <Word>{labels.sending}</Word> : null}
      {phase === 'converting' ? <Word>{labels.converting}</Word> : null}
      {phase === 'ready' ? null : <Bar upload={upload} labels={labels} dataTestId={dataTestId} />}
    </Box>
  );
}

/**
 * The tile of one video, 96 by 72, in the state of `upload.phase`: empty, sending (with the
 * bar), converting, ready (the poster, a play mark and the length), failed and offline. The
 * reason a video failed, and what can be done to it (remove, cancel, retry), are NOT here
 * (they do not fit 72 px, and nothing but its marks sits on the picture): they are
 * `VideoUploadActions`, which the host places below its row.
 */
export function VideoUploadTile({ upload, labels, onAdd, dataTestId = 'video-upload-tile' }: VideoUploadTileProps) {
  const { phase } = upload;
  return (
    <Box
      ref={upload.landRef}
      focusable
      role="status"
      aria-live="polite"
      aria-atomic="true"
      position="relative"
      width={TILE_WIDTH}
      height={TILE_HEIGHT}
      dataTestId={dataTestId}
    >
      {isPressPhase(phase) ? (
        <PressTile phase={phase} labels={labels} onPress={onAdd ?? upload.openPicker} dataTestId={dataTestId} />
      ) : (
        <VideoBody upload={upload} labels={labels} dataTestId={dataTestId} />
      )}
      <FilePicker ref={upload.pickerRef} accept={upload.accept} onFiles={(files) => files[0] && upload.pick(files[0])} />
    </Box>
  );
}
