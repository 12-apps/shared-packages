import React from 'react';
import { StyleSheet, View } from 'react-native';

import { EN_US_INFINITE_SCROLL_LABELS } from '../../../copy/en-US.infinite-scroll';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { Alert } from '../../data-display/Alert/Alert.native';
import { Progress } from '../../data-display/Progress/Progress.native';
import { Text } from '../../typography/Text/Text.native';

import { INFINITE_SCROLL, INFINITE_SCROLL_SPACING } from './InfiniteScroll.metrics';
import { ownWords } from '../../../platform/words-around';

/** A design px on the theme's type scale, as the web's `rem` draws it. */
export const dp = (theme: UiTheme, design: number): number => design * theme.density.factor;

const centred = (theme: UiTheme) => ({
  padding: theme.spacing(INFINITE_SCROLL_SPACING.pad),
});

/** The spinner and `loadingText` beside it; a long line wraps rather than leaving the row. */
export const DefaultLoader: React.FC<{ loadingText: string }> = ({ loadingText }) => {
  const theme = useUiTheme();
  return ownWords(
    <View style={[styles.row, centred(theme)]}>
      <Progress variant="circular" circularSize={dp(theme, INFINITE_SCROLL.loaderSize)} />
      <Text
        size="sm"
        style={[styles.shrink, { marginLeft: theme.spacing(INFINITE_SCROLL_SPACING.gap) }]}
      >
        {loadingText}
      </Text>
    </View>
  );
};

export const DefaultEndMessage: React.FC<{ endText: string }> = ({ endText }) => {
  const theme = useUiTheme();
  return ownWords(
    <View style={[styles.row, centred(theme)]}>
      <Text size="sm" color="secondary" align="center" style={styles.shrink}>
        {endText}
      </Text>
    </View>
  );
};

export const DefaultError: React.FC<{ error: Error; errorText?: string }> = ({
  error,
  errorText = EN_US_INFINITE_SCROLL_LABELS.loadFailed,
}) => {
  const theme = useUiTheme();
  return (
    <Alert variant="danger" style={{ margin: theme.spacing(INFINITE_SCROLL_SPACING.pad) }}>
      {error.message || errorText}
    </Alert>
  );
};

/** The idle tail: a hairline the scroll reaches, named as the web's sentinel is. */
export const Sentinel: React.FC<{ horizontal: boolean }> = ({ horizontal }) => {
  const theme = useUiTheme();
  const thickness = dp(theme, INFINITE_SCROLL.sentinel);
  return (
    <View
      testID="infinite-scroll-sentinel"
      style={
        horizontal
          ? { width: thickness, alignSelf: 'stretch' }
          : { height: thickness, alignSelf: 'stretch' }
      }
    />
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  shrink: { flexShrink: 1 },
});
