import * as React from 'react';
import { ActivityIndicator, Animated, Platform, StyleSheet, View } from 'react-native';

import { PANEL_LOADING } from './Tabs.metrics';
import type { TabPanelProps } from './Tabs.types.native';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { markHere, wordHere } from '../../../tokens/words-on-fill';

const styles = StyleSheet.create({
  panel: { width: '100%' },
  hidden: { display: 'none' },
  loading: { minHeight: PANEL_LOADING.minHeight, alignItems: 'center', justifyContent: 'center' },
});

/** The fallback spinner; its `progressbar` role comes from `ActivityIndicator`. */
function PanelSpinner(): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={styles.loading}>
      <ActivityIndicator
        size={Platform.OS === 'ios' ? 'large' : PANEL_LOADING.spinner}
        color={markHere(theme, theme.palette.primary)}
      />
    </View>
  );
}

interface PanelBodyProps extends Pick<TabPanelProps, 'children' | 'loadingComponent'> {
  loading: boolean;
}

/** What the panel holds. Text, given bare as content or as the placeholder, needs its own `Text` on a device. */
function PanelBody({ children, loading, loadingComponent }: PanelBodyProps): React.JSX.Element {
  const theme = useUiTheme();
  const body = { ...muiTypeStyle(theme, 'body1'), color: wordHere(theme, 'primary') };
  if (!loading) return <>{renderTextChildren(children, body)}</>;
  return loadingComponent ? <>{renderTextChildren(loadingComponent, body)}</> : <PanelSpinner />;
}

/** Fades in when its tab is selected, as the web's `Fade` does; a hidden panel is simply gone. */
function useFadeIn(enabled: boolean, active: boolean, duration: number): Animated.Value {
  const opacity = React.useRef(new Animated.Value(enabled ? 0 : 1)).current;
  React.useEffect(() => {
    if (!enabled || !active) {
      opacity.setValue(enabled ? 0 : 1);
      return undefined;
    }
    const fade = Animated.timing(opacity, { toValue: 1, duration, useNativeDriver: Platform.OS !== 'web' });
    fade.start();
    return () => fade.stop();
  }, [enabled, active, duration, opacity]);
  return opacity;
}

export function TabsPanel({
  children,
  id,
  value,
  animate = false,
  animationDuration = 300,
  persist = false,
  loading = false,
  loadingComponent,
  style,
  testID,
}: TabPanelProps & { testID: string }): React.JSX.Element | null {
  const active = value === id;
  const opacity = useFadeIn(animate, active, animationDuration);
  if (!active && !persist) return null;

  return (
    <Animated.View
      testID={testID}
      id={`tabpanel-${id}`}
      role="tabpanel"
      aria-labelledby={`tab-${id}`}
      style={[styles.panel, animate ? { opacity } : null, style, active ? null : styles.hidden]}
    >
      <PanelBody loading={loading} loadingComponent={loadingComponent}>
        {children}
      </PanelBody>
    </Animated.View>
  );
}
