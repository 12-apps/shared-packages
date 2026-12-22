import type { useUploadTimeLeft } from './UploadProgress.hooks';
import { UPLOAD_STAGE_COUNT, type UploadProgressCopy, type UploadProgressValue } from './UploadProgress.base';

/**
 * WHAT AN UPLOAD'S PROGRESS SHOWS, decided once for both renderers: the words,
 * the figure and which parts are drawn. No MUI and no react-native here.
 */

/** The numbers both renderers draw with, in design px or spacing units. */
export const UPLOAD_PROGRESS_METRICS = {
  spinnerSize: 16,
  spinnerThickness: 5,
  /** Between the word's row, the bar and the time; none while the word is hidden. */
  columnGapUnits: 0.5,
  rowGapUnits: 1,
} as const;

function stageWord(progress: UploadProgressValue, copy: UploadProgressCopy): string {
  return copy[progress.stage];
}

export function percentOf(fraction: number): number {
  return Math.round(Math.min(1, Math.max(0, fraction)) * 100);
}

/** The figure at the right of the stage word: the step while preparing, else the percentage. */
function figureOf(progress: UploadProgressValue, copy: UploadProgressCopy): string | null {
  if (progress.fraction === null) return null;
  if (progress.stage === 'preparing') return copy.step(progress.step ?? 1, UPLOAD_STAGE_COUNT);
  return copy.percent(percentOf(progress.fraction));
}

/** A part's test id under the component's own. */
export const part = (dataTestId: string, suffix: string): string => `${dataTestId}-${suffix}`;

/** No estimate to draw: `saving`, or a stage whose fraction is unknown. */
const isSpinning = (progress: UploadProgressValue): boolean =>
  progress.stage === 'saving' || progress.fraction === null;

interface Shown {
  /** The progress the bar draws, or `null` when there is no bar. */
  bar: UploadProgressValue | null;
  /** The stage word is visually hidden (idle, or the compact size). */
  hidden: boolean;
  word: string;
  spinning: boolean;
  figure: string | null;
  timeLine: string | null;
}

/** What one render shows; everything empty while idle. */
export function shownOf(
  progress: UploadProgressValue | null,
  copy: UploadProgressCopy,
  time: ReturnType<typeof useUploadTimeLeft>,
  compact: boolean,
): Shown {
  if (!progress) return { bar: null, hidden: true, word: '', spinning: false, figure: null, timeLine: null };
  const spinning = isSpinning(progress);
  const format = time?.kind === 'total' ? copy.totalSecondsLeft : copy.secondsLeft;
  return {
    bar: spinning ? null : progress,
    hidden: compact,
    word: stageWord(progress, copy),
    spinning,
    figure: compact || spinning ? null : figureOf(progress, copy),
    timeLine: compact || !time ? null : format(time.seconds),
  };
}
