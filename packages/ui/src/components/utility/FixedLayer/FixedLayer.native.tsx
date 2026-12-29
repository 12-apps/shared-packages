import * as React from 'react';
import { type LayoutChangeEvent, StyleSheet, View, type ViewStyle } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { OnPage } from '../../../platform/on-page.native';
import { OverlayScope } from '../../../platform/overlay-scope.native';
import { useOptionalSafeAreaInsets } from '../../../platform/safe-area.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { resolveBoxLayout } from '../../layout/Box/box-layout';
import type { FixedLayerBaseProps, FixedLayerEdge, FixedLayerWidth } from './FixedLayer.base';
import type { InlineLevel } from '../../../platform/inline-level';

export type { FixedLayerBaseProps, FixedLayerEdge, FixedLayerLevel, FixedLayerSurface, FixedLayerWidth } from './FixedLayer.base';
export { FIXED_LAYER_ROOM_VAR, fixedLayerRoom } from './FixedLayer.base';

/** The native `FixedLayer`: the shared contract, nothing more. */
export type FixedLayerProps = FixedLayerBaseProps;

/**
 * At `edge`, padded by its inset (and the side insets for `screen`); 0 with no provider.
 * With a `margin` the insets are outside the box with it.
 */
function placementStyle(edge: FixedLayerEdge, width: FixedLayerWidth, insets: EdgeInsets, margin: number): ViewStyle {
  const left = width === 'screen' ? insets.left : 0;
  const right = width === 'screen' ? insets.right : 0;
  const held = margin + insets[edge];
  if (!margin) {
    return { [edge]: 0, [edge === 'bottom' ? 'paddingBottom' : 'paddingTop']: held, paddingLeft: left, paddingRight: right };
  }
  return {
    [edge]: 0,
    [edge === 'bottom' ? 'marginBottom' : 'marginTop']: held,
    marginLeft: margin + left,
    marginRight: margin + right,
  };
}

/**
 * Reports what the layer covers from its edge, its height and the room `outside` its box there: once per change, from
 * `onLayout` or a new `outside`, and 0 on unmount when one was reported.
 */
function useHeightReport(
  onHeightChange: ((height: number) => void) | undefined,
  outside: number,
): (event: LayoutChangeEvent) => void {
  const report = React.useRef(onHeightChange);
  report.current = onHeightChange;
  const last = React.useRef<number | null>(null);
  const box = React.useRef<number | null>(null);

  const tell = React.useCallback(() => {
    if (box.current === null || box.current + outside === last.current) return;
    last.current = box.current + outside;
    report.current?.(last.current);
  }, [outside]);
  React.useEffect(tell, [tell]);

  React.useEffect(
    () => () => {
      if (last.current !== null) report.current?.(0);
    },
    [],
  );

  return React.useCallback((event: LayoutChangeEvent) => {
    box.current = event.nativeEvent.layout.height;
    tell();
  }, [tell]);
}

/**
 * The native layer: no `position: fixed` and no portal. It is drawn `absolute` at the edge of the view it is written
 * in, at `zIndex.appBar` (`layer="modal"`: `zIndex.modal`), so written in the screen's ROOT view — beside the
 * `ScrollView`, never inside it — it holds the screen's edge while the content
 * scrolls under it. It takes no room: `onHeightChange` reports its height
 * (from `onLayout`) for the scroller to pad its end with. The edge's safe-area
 * inset pads it inside its `surface` (the colour `Box`'s `bg` paints), so the
 * strip is painted; with no `SafeAreaProvider` above, the inset is 0. Write it
 * outside any `SafeAreaView`, or the inset is padded twice. With a `margin` the
 * inset is outside the box with it, and the content behind takes the touches there.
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
  margin: units = 0,
  layer = 'appBar',
  disablePortal,
  ...testIdProps
}: FixedLayerProps): React.JSX.Element {
  const theme = useUiTheme();
  const insets = useOptionalSafeAreaInsets();
  const margin = theme.spacing(units);
  const onLayout = useHeightReport(onHeightChange, margin ? margin + insets[edge] : 0);
  const placement = { zIndex: theme.zIndex[layer], ...placementStyle(edge, width, insets, margin) };
  const background = surface ? { backgroundColor: resolveBoxLayout({ bg: surface }, theme).backgroundColor } : null;

  return (
    <View
      testID={resolveTestId(testIdProps)}
      role={label ? 'region' : undefined}
      aria-label={label}
      onLayout={onLayout}
      style={[styles.layer, placement, background]}
    >
      <OnPage veil={!surface}>
        <OverlayScope inPage={disablePortal}>{children}</OverlayScope>
      </OnPage>
    </View>
  );
}

(FixedLayer as InlineLevel).inlineLevel = true;

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, right: 0, flexDirection: 'column' },
});
