import * as React from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { TRACK_LABEL } from './Switch.metrics';
import type { UiTheme } from '../../../tokens/theme';

/** The `label` variant's word inside the track, for the state it is in. The thumb covers only part of the other
 * word, whose ink is for the other state's ground: it is hidden and keeps its place, so neither word moves. */
export function TrackLabels({
  theme,
  onText,
  offText,
  checked,
  contrastText,
}: {
  theme: UiTheme;
  onText?: string;
  offText?: string;
  checked: boolean;
  contrastText: string;
}): React.JSX.Element {
  const inset = theme.spacing(TRACK_LABEL.insetUnits);
  const base = {
    fontFamily: theme.typography.fontFamily,
    fontSize: TRACK_LABEL.fontSize,
    fontWeight: String(TRACK_LABEL.fontWeight) as 'normal',
  };
  return (
    <View style={styles.trackLabels}>
      <RNText style={[base, { color: contrastText, marginLeft: inset, opacity: checked ? 1 : 0 }]}>{onText ?? ''}</RNText>
      <RNText style={[base, { color: theme.palette.text.secondary, marginRight: inset, opacity: checked ? 0 : 1 }]}>
        {offText ?? ''}
      </RNText>
    </View>
  );
}

const styles = StyleSheet.create({
  trackLabels: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    pointerEvents: 'none',
  },
});
