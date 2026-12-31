import * as React from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { part, percentOf, shownOf } from './UploadProgress.core';
import { UPLOAD_PROGRESS_METRICS } from './UploadProgress.metrics';
import { useUploadTimeLeft } from './UploadProgress.hooks';
import type { UploadProgressValue } from './UploadProgress.base';
import type { UploadProgressProps } from './UploadProgress.types.native';
import { useAnnouncement } from '../../../platform/announce.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { webData } from '../../../platform/web-data';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { MUI_FONT_WEIGHT_MEDIUM, muiTypeStyle } from '../../../tokens/mui-type';
import { plainHere } from '../../../tokens/words-on-fill';
import { Progress } from '../../data-display/Progress/Progress.native';
import { VISUALLY_HIDDEN_NATIVE_STYLE } from '../../utility/VisuallyHidden/VisuallyHidden.native';

/**
 * The native `UploadProgress`: the web's three stages, bar and time left, said
 * by the same rules (`UploadProgress.core`).
 *
 * The stage word is the only text announced: `role="status"` and `aria-live`
 * in a browser and on Android, spoken outright on iOS, which has no live
 * region. It stays mounted, empty, while idle, so the first stage is heard.
 */
export function UploadProgress({
  progress,
  copy,
  size = 'regular',
  dataTestId = 'upload-progress',
  style,
}: UploadProgressProps): React.JSX.Element {
  const theme = useUiTheme();
  const shown = shownOf(progress, copy, useUploadTimeLeft(progress), size === 'compact');
  useAnnouncement(shown.word, 'polite');
  return (
    <View
      testID={dataTestId}
      {...webData({ stage: progress?.stage ?? 'idle', size })}
      style={[{ gap: shown.hidden ? 0 : theme.spacing(UPLOAD_PROGRESS_METRICS.columnGapUnits) }, styles.block, style]}
    >
      <View style={[styles.row, { gap: theme.spacing(UPLOAD_PROGRESS_METRICS.rowGapUnits) }]}>
        {shown.spinning ? <Spinner dataTestId={dataTestId} /> : null}
        <StageStatus word={shown.word} hidden={shown.hidden} dataTestId={dataTestId} />
        {shown.figure ? <Caption testID={part(dataTestId, 'figure')}>{shown.figure}</Caption> : null}
      </View>
      {shown.bar ? <Bar progress={shown.bar} label={shown.word} dataTestId={dataTestId} /> : null}
      {shown.timeLine ? <Caption testID={part(dataTestId, 'time')}>{shown.timeLine}</Caption> : null}
    </View>
  );
}

UploadProgress.displayName = 'UploadProgress';
(UploadProgress as InlineLevel).inlineLevel = false;

function Bar({
  progress,
  label,
  dataTestId,
}: {
  progress: UploadProgressValue;
  label: string;
  dataTestId: string;
}): React.JSX.Element {
  return (
    <Progress
      accessible
      size="sm"
      value={percentOf(progress.fraction ?? 0)}
      aria-label={label}
      dataTestId={part(dataTestId, 'bar')}
    />
  );
}

/** A stage with no estimate. Hidden from a screen reader, as on the web: the word beside it says the stage. */
function Spinner({ dataTestId }: { dataTestId: string }): React.JSX.Element {
  return (
    <View aria-hidden testID={part(dataTestId, 'spinner')}>
      <Progress
        variant="circular"
        circularSize={UPLOAD_PROGRESS_METRICS.spinnerSize}
        thickness={UPLOAD_PROGRESS_METRICS.spinnerThickness}
      />
    </View>
  );
}

/** The live region: the stage word and nothing else, one element from idle on. */
function StageStatus({ word, hidden, dataTestId }: { word: string; hidden: boolean; dataTestId: string }): React.JSX.Element {
  const theme = useUiTheme();
  const shownStyle = [
    muiTypeStyle(theme, 'body2'),
    styles.word,
    { color: plainHere(theme, 'primary') },
  ];
  return (
    <RNText
      role="status"
      aria-live="polite"
      testID={part(dataTestId, 'stage')}
      style={hidden ? VISUALLY_HIDDEN_NATIVE_STYLE : shownStyle}
    >
      {word}
    </RNText>
  );
}

function Caption({ children, testID }: { children: string; testID: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <RNText testID={testID} style={[muiTypeStyle(theme, 'caption'), { color: plainHere(theme, 'secondary') }]}>
      {children}
    </RNText>
  );
}

const styles = StyleSheet.create({
  block: { minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  word: { flex: 1, minWidth: 0, fontWeight: `${MUI_FONT_WEIGHT_MEDIUM}` },
});
