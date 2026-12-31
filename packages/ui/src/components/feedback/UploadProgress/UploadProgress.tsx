import Box from '@mui/material/Box/index.js';
import CircularProgress from '@mui/material/CircularProgress/index.js';
import Typography from '@mui/material/Typography/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import { Progress } from '../../data-display/Progress';
import { VISUALLY_HIDDEN_SX } from '../../../platform/visually-hidden';
import { rem } from '../../../tokens/relative';
import { markHere, plainHere } from '../../../tokens/words-on-fill';
import { part, percentOf, shownOf } from './UploadProgress.core';
import { UPLOAD_PROGRESS_METRICS } from './UploadProgress.metrics';
import { useUploadTimeLeft } from './UploadProgress.hooks';
import type { UploadProgressProps, UploadProgressValue } from './UploadProgress.types';

/**
 * Where a photo is, while it goes up: the stage, a bar, and the time left.
 *
 * Three stages, in the order an upload lives them — the browser re-encoding
 * (`preparing`, with its step "1 of 3"), the bytes going up (`sending`, with a
 * percentage), the server cutting its crops (`saving`). Every number is the
 * caller's estimate or nothing: a stage that cannot be estimated — `saving`
 * always, any stage whose fraction is unknown — is a spinner and the stage
 * word, no bar and no number (the spinner stands in, by the owner's decision).
 *
 * Accessibility: the stage word is a polite live region (`role="status"`) and
 * is the ONLY text in it, so a screen reader hears each stage change once and
 * never every percent. The region stays mounted, empty, while idle: a live
 * region created together with its first text is often not announced, and
 * that first text is the upload starting. The bar is a `progressbar` named by
 * the stage, with `aria-valuenow`.
 */

function Bar({
  progress,
  label,
  dataTestId,
}: {
  progress: UploadProgressValue;
  label: string;
  dataTestId: string;
}): React.ReactElement {
  return (
    <Progress
      size="sm"
      value={percentOf(progress.fraction ?? 0)}
      aria-label={label}
      dataTestId={part(dataTestId, 'bar')}
    />
  );
}

/** The spinner a stage with no estimate shows. `disableShrink`: a constant arc, never a dot mid-animation. */
function Spinner({ dataTestId }: { dataTestId: string }): React.ReactElement {
  const theme = useTheme();
  return (
    <CircularProgress
      size={rem(theme, UPLOAD_PROGRESS_METRICS.spinnerSize)}
      thickness={UPLOAD_PROGRESS_METRICS.spinnerThickness}
      disableShrink
      sx={{ color: markHere(theme, theme.palette.primary) }}
      aria-hidden
      data-testid={part(dataTestId, 'spinner')}
    />
  );
}

const ROW_SX = { display: 'flex', alignItems: 'center', gap: UPLOAD_PROGRESS_METRICS.rowGapUnits, minWidth: 0 } as const;

/** The live region: the stage word and nothing else, at ONE place in the tree from idle on. */
function StageStatus({ word, hidden, dataTestId }: { word: string; hidden: boolean; dataTestId: string }): React.ReactElement {
  const theme = useTheme();
  return (
    <Typography
      component="span"
      role="status"
      aria-live="polite"
      variant="body2"
      data-testid={part(dataTestId, 'stage')}
      sx={hidden ? VISUALLY_HIDDEN_SX : { color: plainHere(theme, 'primary'), fontWeight: 'fontWeightMedium', flex: 1, minWidth: 0 }}
    >
      {word}
    </Typography>
  );
}

function Caption({ children, testId }: { children: React.ReactNode; testId: string }): React.ReactElement {
  const theme = useTheme();
  return (
    <Typography variant="caption" sx={{ color: plainHere(theme, 'secondary') }} data-testid={testId}>
      {children}
    </Typography>
  );
}

export function UploadProgress({
  progress,
  copy,
  size = 'regular',
  dataTestId = 'upload-progress',
}: UploadProgressProps): React.ReactElement {
  const time = useUploadTimeLeft(progress);
  const shown = shownOf(progress, copy, time, size === 'compact');
  return (
    <Box
      data-testid={dataTestId}
      data-stage={progress?.stage ?? 'idle'}
      data-size={size}
      sx={{ display: 'flex', flexDirection: 'column', gap: shown.hidden ? 0 : UPLOAD_PROGRESS_METRICS.columnGapUnits, minWidth: 0 }}
    >
      <Box sx={ROW_SX}>
        {shown.spinning && <Spinner dataTestId={dataTestId} />}
        <StageStatus word={shown.word} hidden={shown.hidden} dataTestId={dataTestId} />
        {shown.figure && <Caption testId={part(dataTestId, 'figure')}>{shown.figure}</Caption>}
      </Box>
      {shown.bar && <Bar progress={shown.bar} label={shown.word} dataTestId={dataTestId} />}
      {shown.timeLine && <Caption testId={part(dataTestId, 'time')}>{shown.timeLine}</Caption>}
    </Box>
  );
}

UploadProgress.displayName = 'UploadProgress';
