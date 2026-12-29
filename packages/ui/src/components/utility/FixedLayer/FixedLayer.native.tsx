import * as React from 'react';
import { type LayoutChangeEvent, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { OnPage } from '../../../platform/on-page.native';
import { OverlayScope } from '../../../platform/overlay-scope.native';
import { useOptionalSafeAreaInsets } from '../../../platform/safe-area.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { resolveBoxLayout } from '../../layout/Box/box-layout';
import { pxAsDp } from '../../layout/Box/box-px';
import type { FixedLayerBaseProps, FixedLayerEdge, FixedLayerWidth } from './FixedLayer.base';
import type { InlineLevel } from '../../../platform/inline-level';

export type { FixedLayerBaseProps, FixedLayerEdge, FixedLayerLevel, FixedLayerSurface, FixedLayerWidth } from './FixedLayer.base';
export { FIXED_LAYER_ROOM_VAR, fixedLayerRoom } from './FixedLayer.base';

/** The native `FixedLayer`: the shared contract, nothing more. */
export type FixedLayerProps = FixedLayerBaseProps;

/**
 * At `edge`, with the side insets for `screen`; 0 with no provider. With a
 * `margin` the insets, the edge's too, are outside the box with it.
 */
function placementStyle(edge: FixedLayerEdge, width: FixedLayerWidth, insets: EdgeInsets, margin: number): ViewStyle {
  const left = width === 'screen' ? insets.left : 0;
  const right = width === 'screen' ? insets.right : 0;
  if (!margin) return { [edge]: 0, paddingLeft: left, paddingRight: right };
  return {
    [edge]: 0,
    [edge === 'bottom' ? 'marginBottom' : 'marginTop']: margin + insets[edge],
    marginLeft: margin + left,
    marginRight: margin + right,
  };
}

/** The edge's safe-area strip, which the box paints: its own padding, whatever holds the box. */
const stripStyle = (edge: FixedLayerEdge, inset: number): ViewStyle => (edge === 'bottom' ? { paddingBottom: inset } : { paddingTop: inset });

/** An `offset` holds the layer off its edge, with nothing of the edge's own left outside the box. */
const heldOff = (edge: FixedLayerEdge, off: number): ViewStyle =>
  edge === 'bottom' ? { bottom: off, marginBottom: 0 } : { top: off, marginTop: 0 };

/** Where the layer is: its placement, the safe-area `strip` inside its box, and what it covers outside its box at the edge, for the height it reports. */
function usePlacement({ edge, width, margin: units, offset, layer }: Required<Pick<FixedLayerBaseProps, 'edge' | 'width' | 'margin' | 'layer'>> & Pick<FixedLayerBaseProps, 'offset'>) {
  const theme = useUiTheme();
  const insets = useOptionalSafeAreaInsets();
  const margin = theme.spacing(units);
  const placement: ViewStyle = { zIndex: theme.zIndex[layer], ...placementStyle(edge, width, insets, margin) };
  if (offset === undefined) {
    return margin ? { placement, strip: null, outside: margin + insets[edge] } : { placement, strip: stripStyle(edge, insets[edge]), outside: 0 };
  }
  const off = theme.spacing(offset) + insets[edge];
  return { placement: { ...placement, ...heldOff(edge, off) }, strip: null, outside: off };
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
 * in, at `zIndex.appBar` (`layer="modal"`: `zIndex.modal`, `layer="snackbar"`: `zIndex.snackbar`), so written in the screen's ROOT view — beside the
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
  margin = 0,
  offset,
  offsetVar: _offsetVar,
  maxWidth,
  radius,
  layer = 'appBar',
  disablePortal,
  ...testIdProps
}: FixedLayerProps): React.JSX.Element {
  const theme = useUiTheme();
  const { placement, strip, outside } = usePlacement({ edge, width, margin, offset, layer });
  const onLayout = useHeightReport(onHeightChange, outside);
  const corners = radius ? { borderRadius: pxAsDp(radius) } : null;
  const background = surface ? { backgroundColor: resolveBoxLayout({ bg: surface }, theme).backgroundColor } : null;

  const layerIn = (style: StyleProp<ViewStyle>): React.JSX.Element => (
    <View testID={resolveTestId(testIdProps)} role={label ? 'region' : undefined} aria-label={label} onLayout={onLayout} style={[style, background]}>
      <OnPage veil={!surface}>
        <OverlayScope inPage={disablePortal}>{children}</OverlayScope>
      </OnPage>
    </View>
  );
  if (maxWidth === undefined) return layerIn([styles.layer, placement, strip, corners]);

  // The row centres the box, which `alignSelf` does not do for an absolute one, and lets a touch at its sides through.
  return (
    <View pointerEvents="box-none" style={[styles.layer, styles.centred, placement]}>
      {layerIn([styles.box, { maxWidth: pxAsDp(maxWidth) }, strip, corners])}
    </View>
  );
}

(FixedLayer as InlineLevel).inlineLevel = true;

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, right: 0, flexDirection: 'column' },
  centred: { flexDirection: 'row', justifyContent: 'center' },
  box: { flexGrow: 1, flexShrink: 1, flexBasis: 0, flexDirection: 'column' },
});
