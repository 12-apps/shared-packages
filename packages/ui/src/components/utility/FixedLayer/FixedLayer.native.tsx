import * as React from 'react';
import { type LayoutChangeEvent, StyleSheet, View, type ViewStyle } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { OverlayScope } from '../../../platform/overlay-scope.native';
import { useOptionalSafeAreaInsets } from '../../../platform/safe-area.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { resolveBoxLayout } from '../../layout/Box/box-layout';
import type { FixedLayerBaseProps, FixedLayerEdge, FixedLayerWidth } from './FixedLayer.base';
import type { InlineLevel } from '../../../platform/inline-level';
import { OnPageTheme } from '../../../provider/PageTheme.native';

export type { FixedLayerBaseProps, FixedLayerEdge, FixedLayerLevel, FixedLayerSurface, FixedLayerWidth } from './FixedLayer.base';
export { FIXED_LAYER_ROOM_VAR, fixedLayerRoom } from './FixedLayer.base';

/** The native `FixedLayer`: the shared contract, nothing more. */
export type FixedLayerProps = FixedLayerBaseProps;

/** At `edge`, padded by its inset (and the side insets for `screen`); 0 with no provider. */
function placementStyle(edge: FixedLayerEdge, width: FixedLayerWidth, insets: EdgeInsets, zIndex: number): ViewStyle {
  return {
    [edge]: 0,
    zIndex,
    [edge === 'bottom' ? 'paddingBottom' : 'paddingTop']: insets[edge],
    ...(width === 'screen' ? { paddingLeft: insets.left, paddingRight: insets.right } : null),
  };
}

/** `onLayout` reporting each new height once, and 0 on unmount when one was reported. */
function useHeightReport(onHeightChange: ((height: number) => void) | undefined): (event: LayoutChangeEvent) => void {
  const report = React.useRef(onHeightChange);
  report.current = onHeightChange;
  const last = React.useRef<number | null>(null);

  React.useEffect(
    () => () => {
      if (last.current !== null) report.current?.(0);
    },
    [],
  );

  return React.useCallback((event: LayoutChangeEvent) => {
    const { height } = event.nativeEvent.layout;
    if (height === last.current) return;
    last.current = height;
    report.current?.(height);
  }, []);
}

/**
 * The native layer: no `position: fixed` and no portal. It is drawn `absolute` at the edge of the view it is written
 * in, at `zIndex.appBar` (`layer="modal"`: `zIndex.modal`), so written in the screen's ROOT view — beside the
 * `ScrollView`, never inside it — it holds the screen's edge while the content
 * scrolls under it. It takes no room: `onHeightChange` reports its height
 * (from `onLayout`) for the scroller to pad its end with. The edge's safe-area
 * inset pads it inside its `surface` (the colour `Box`'s `bg` paints), so the
 * strip is painted; with no `SafeAreaProvider` above, the inset is 0. Write it
 * outside any `SafeAreaView`, or the inset is padded twice.
 *
 * There is no page column on a device: `column` and `screen` both span the
 * root view; `screen` also pads the side insets (a landscape notch). `disablePortal`
 * moves nothing here; it says a form around the layer is still its form.
 */
export function FixedLayer({
  children,
  edge = 'bottom',
  width = 'column',
  onHeightChange,
  label,
  surface,
  layer = 'appBar',
  disablePortal,
  ...testIdProps
}: FixedLayerProps): React.JSX.Element {
  const theme = useUiTheme();
  const insets = useOptionalSafeAreaInsets();
  const onLayout = useHeightReport(onHeightChange);
  const placement = placementStyle(edge, width, insets, theme.zIndex[layer]);
  const background = surface ? { backgroundColor: resolveBoxLayout({ bg: surface }, theme).backgroundColor } : null;

  return (
    <View
      testID={resolveTestId(testIdProps)}
      role={label ? 'region' : undefined}
      aria-label={label}
      onLayout={onLayout}
      style={[styles.layer, placement, background]}
    >
      <OnPageTheme paper={Boolean(surface)}>
        <OverlayScope inPage={disablePortal}>{children}</OverlayScope>
      </OnPageTheme>
    </View>
  );
}

(FixedLayer as InlineLevel).inlineLevel = true;

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, right: 0, flexDirection: 'column' },
});
