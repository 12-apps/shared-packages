import * as React from 'react';
import { Platform, Text, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { usePinDrag } from './RegionMap.drag.native';
import type { PlaneBox, Projection } from './RegionMap.helpers';
import { drawingInk } from './RegionMap.ink';
import { PIN_HOLE, PIN_PATH, PIN_VIEW_BOX, REGION_MAP_METRICS } from './RegionMap.metrics';
import { ARROWS, fractionOf, nudged } from './RegionMap.pin';
import type { BoxSize } from './RegionMap.size.native';
import type { RegionMapCenter, RegionMapPin } from './RegionMap.types';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { webKeyDown } from '../../../platform/web-keys';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

const M = REGION_MAP_METRICS.pin;

/** The arrow keys, offered as actions to a screen reader: it says each sign in its own language. */
const SIGNS: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' };
const ACTIONS = Object.keys(ARROWS).map((name) => ({ name, label: SIGNS[name] }));

/** In a browser the page must not scroll under a finger that drags the pin. */
const HOLDS_TOUCH = (Platform.OS === 'web' ? { touchAction: 'none' } : null) as ViewStyle | null;

/** Wider than any map: the chip's text takes one line whatever its length. */
const CHIP_ROOM = 2000;

/** The teardrop, its tip at the bottom. */
function PinMark(): React.JSX.Element {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={{ pointerEvents: 'none' }}>
      <Svg width={M.markWidth * fontScale} height={M.markHeight * fontScale} viewBox={PIN_VIEW_BOX}>
        <Path d={PIN_PATH} fill={drawingInk(theme).pin} stroke={theme.palette.background.paper} strokeWidth={M.stroke} />
        <Circle {...PIN_HOLE} r={M.hole} fill={theme.palette.background.paper} />
      </Svg>
    </View>
  );
}

/** What the pin is, beside it; its name to a screen reader is the pin's own. */
function PinChip({ label, left }: { label: RegionMapPin['label']; left: number }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View aria-hidden style={{ position: 'absolute', pointerEvents: 'none', left, top: 0, width: CHIP_ROOM, flexDirection: 'row' }}>
      <Text
        style={{
          paddingHorizontal: theme.spacing(0.75),
          borderRadius: theme.radius.md / 2,
          borderWidth: 1,
          borderColor: theme.palette.divider,
          backgroundColor: theme.palette.background.paper,
          color: theme.palette.text.primary,
          fontFamily: theme.typography.fontFamily,
          fontSize: M.chipFontSize,
          lineHeight: M.chipFontSize * 1.5,
          fontWeight: '600',
        }}
      >
        {label}
      </Text>
    </View>
  );
}

/** The movable centre: its tip on the point, dragged with a finger or stepped by an arrow. */
export function PinMarker({
  pin,
  center,
  projection,
  view,
  stage,
  testId,
}: {
  pin: RegionMapPin;
  center: RegionMapCenter;
  projection: Projection;
  view: PlaneBox;
  stage: BoxSize | null;
  testId: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const ring = useFocusRing();
  const [width, height] = [M.width * fontScale, M.height * fontScale];
  const at = fractionOf(view, projection.project([pin.at.latitude, pin.at.longitude]));
  const corner = { x: at.x * (stage?.width ?? 0) - width / 2, y: at.y * (stage?.height ?? 0) - height };
  const drag = usePinDrag({ pin, center, view, stage, corner });
  const step = (name: string): boolean => {
    const arrow = ARROWS[name];
    if (!arrow || pin.disabled) return false;
    const next = nudged({ pin, center, projection, view }, arrow);
    pin.onMove?.(next);
    pin.onDrop(next);
    return true;
  };
  return (
    <View
      accessible
      role="button"
      aria-label={pin.ariaLabel}
      aria-disabled={pin.disabled || undefined}
      tabIndex={pin.disabled ? -1 : 0}
      accessibilityActions={pin.disabled ? [] : ACTIONS}
      onAccessibilityAction={({ nativeEvent }) => step(nativeEvent.actionName)}
      testID={`${testId}-pin`}
      {...drag}
      {...ring.handlers}
      {...webKeyDown((event) => {
        if (step(event.key)) event.preventDefault();
      })}
      style={[
        {
          position: 'absolute',
          left: `${at.x * 100}%`,
          top: `${at.y * 100}%`,
          width,
          height,
          marginLeft: -width / 2,
          marginTop: -height,
          alignItems: 'center',
          justifyContent: 'flex-end',
          borderRadius: theme.radius.md,
        },
        HOLDS_TOUCH,
        ring.focused && { outlineStyle: 'solid', outlineWidth: M.ring, outlineOffset: M.ring, outlineColor: drawingInk(theme).pin },
      ]}
    >
      <PinMark />
      <PinChip label={pin.label} left={width * M.chipLeft} />
    </View>
  );
}
