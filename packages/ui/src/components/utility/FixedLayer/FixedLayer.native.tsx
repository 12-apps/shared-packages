import * as React from 'react';
import { type LayoutChangeEvent, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { FixedLayerBaseProps } from './FixedLayer.base';

export type { FixedLayerBaseProps, FixedLayerEdge, FixedLayerWidth } from './FixedLayer.base';
export { FIXED_LAYER_ROOM_VAR, fixedLayerRoom } from './FixedLayer.base';

/** The native `FixedLayer`: the shared contract, nothing more. */
export type FixedLayerProps = FixedLayerBaseProps;

/**
 * The native layer: no `position: fixed` and no portal (the native `Portal`
 * is FUT-7278's). It is drawn `absolute` at the edge of the view it is written
 * in, at `zIndex.appBar`, so written in the screen's ROOT view — beside the
 * `ScrollView`, never inside it — it holds the screen's edge while the content
 * scrolls under it. It takes no room: `onHeightChange` reports its height
 * (from `onLayout`) for the scroller to pad its end with. The edge's safe-area
 * inset pads it; with no `SafeAreaProvider` above, the inset is 0.
 *
 * There is no page column on a device: `column` and `screen` both span the
 * root view; `screen` also pads the side insets (a landscape notch).
 */
export function FixedLayer({
  children,
  edge = 'bottom',
  width = 'column',
  onHeightChange,
  label,
  ...testIdProps
}: FixedLayerProps): React.JSX.Element {
  const theme = useUiTheme();
  const insets = React.useContext(SafeAreaInsetsContext);
  const report = React.useRef(onHeightChange);
  report.current = onHeightChange;
  const last = React.useRef<number | null>(null);

  React.useEffect(
    () => () => {
      if (last.current !== null) report.current?.(0);
    },
    [],
  );

  const onLayout = React.useCallback((event: LayoutChangeEvent) => {
    const { height } = event.nativeEvent.layout;
    if (height === last.current) return;
    last.current = height;
    report.current?.(height);
  }, []);

  const placement: ViewStyle = {
    [edge]: 0,
    zIndex: theme.zIndex.appBar,
    [edge === 'bottom' ? 'paddingBottom' : 'paddingTop']: insets?.[edge] ?? 0,
    ...(width === 'screen' ? { paddingLeft: insets?.left ?? 0, paddingRight: insets?.right ?? 0 } : null),
  };

  return (
    <View
      testID={resolveTestId(testIdProps)}
      role={label ? 'region' : undefined}
      aria-label={label}
      onLayout={onLayout}
      style={[styles.layer, placement]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, right: 0, flexDirection: 'column' },
});
