import * as React from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { CONTROL, controlsBox, LAYOUT } from './chromeLayout.native';
import { MAX_ZOOM, MIN_ZOOM } from './MapPreview.constants';
import type { MapType } from './MapPreview.types';
import type { MapPreviewCopy } from '../../../copy/data-display';
import { Icon } from '../../../icons/Icon.native';
import Fullscreen from '../../../icons/glyphs/Fullscreen';
import FullscreenExit from '../../../icons/glyphs/FullscreenExit';
import Layers from '../../../icons/glyphs/Layers';
import MyLocation from '../../../icons/glyphs/MyLocation';
import ZoomIn from '../../../icons/glyphs/ZoomIn';
import ZoomOut from '../../../icons/glyphs/ZoomOut';
import type { IconGlyph } from '../../../icons/Icon.types';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { useKeptFocus } from '../../../platform/kept-focus.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import type { UiTheme } from '../../../tokens/theme';

interface ControlProps {
  glyph: IconGlyph;
  label: string;
  onPress: () => void;
  testID: string;
  disabled?: boolean;
  /** What the control is on now, read after its name. */
  value?: string;
  expanded?: boolean;
}

const faceStyle = (theme: UiTheme, pressed: boolean, focused: boolean): ViewStyle => ({
  backgroundColor: pressed ? theme.palette.background.paper : alpha(theme.palette.background.paper, 0.95),
  borderColor: alpha(theme.palette.divider, 0.2),
  boxShadow: ELEVATION_SHADOWS[2],
  transform: [{ scale: pressed ? 1.05 : 1 }],
  outlineColor: theme.palette.primary.main,
  outlineWidth: focused ? 2 : 0,
});

const Control = React.forwardRef<View, ControlProps>(function Control(
  { glyph, label, onPress, testID, disabled = false, value, expanded },
  ref,
) {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  // At a zoom limit the button goes off under the focus, which stays on it.
  const kept = useKeptFocus(ref, disabled);
  const { active, disabled: inert } = theme.palette.action;
  return (
    <Pressable
      {...kept}
      {...handlers}
      role="button"
      aria-label={label}
      aria-valuetext={value}
      aria-expanded={expanded}
      onPress={disabled ? undefined : onPress}
      testID={testID}
      style={[styles.press, disabled ? styles.idle : null]}
    >
      {({ pressed }) => (
        <View style={[styles.face, faceStyle(theme, pressed && !disabled, focused), disabled ? styles.disabled : null]}>
          <Icon glyph={glyph} size={CONTROL.glyph} color={disabled ? inert : active} />
        </View>
      )}
    </Pressable>
  );
});

export interface MapControlBarProps {
  copy: Required<MapPreviewCopy>;
  zoom: number;
  mapType: MapType;
  /** The map's height, where it is known: a short one takes the controls in more columns. */
  height: number | undefined;
  fullscreen: boolean;
  fullscreenRef: React.Ref<View>;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onCenter: () => void;
  onToggleMapType: () => void;
  onToggleFullscreen: () => void;
}

export function MapControlBar({
  copy,
  zoom,
  mapType,
  height,
  fullscreen,
  fullscreenRef,
  onZoomIn,
  onZoomOut,
  onCenter,
  onToggleMapType,
  onToggleFullscreen,
}: MapControlBarProps): React.JSX.Element {
  return (
    <View testID="map-controls" style={[LAYOUT.controls, controlsBox(height)]}>
      <Control glyph={ZoomIn} label={copy.zoomIn} onPress={onZoomIn} disabled={zoom >= MAX_ZOOM} testID="zoom-in-button" />
      <Control glyph={ZoomOut} label={copy.zoomOut} onPress={onZoomOut} disabled={zoom <= MIN_ZOOM} testID="zoom-out-button" />
      <Control glyph={MyLocation} label={copy.center} onPress={onCenter} testID="center-button" />
      <Control
        glyph={Layers}
        label={copy.mapType}
        value={copy.mapTypeNames[mapType]}
        onPress={onToggleMapType}
        testID="map-type-button"
      />
      <Control
        ref={fullscreenRef}
        glyph={fullscreen ? FullscreenExit : Fullscreen}
        label={copy.fullscreen}
        expanded={fullscreen}
        onPress={onToggleFullscreen}
        testID="fullscreen-button"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  press: { width: CONTROL.press, height: CONTROL.press, alignItems: 'center', justifyContent: 'center' },
  face: {
    width: CONTROL.face,
    height: CONTROL.face,
    borderRadius: CONTROL.face / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    outlineStyle: 'solid',
    outlineOffset: 2,
  },
  idle: { cursor: 'auto' },
  disabled: { opacity: 0.5, backgroundColor: 'transparent' },
});
