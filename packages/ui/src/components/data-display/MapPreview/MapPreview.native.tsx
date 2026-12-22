import * as React from 'react';
import {
  Modal,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { MapChrome } from './MapChrome.native';
import type { Ground } from './mapGround';
import { GroundFill } from './GroundFill.native';
import { CentreMarker, MapMarkers, useBounce } from './MapMarkers.native';
import { HeatmapOverlay, RouteOverlay } from './MapOverlays.native';
import { mapHeight } from './mapPosition.native';
import type { MapPreviewProps } from './MapPreview.types.native';
import { resolveMapCopy, resolveMapPreviewProps, type ResolvedMapPreviewProps } from './mapProps';
import { MapSurface } from './MapSurface.native';
import { useMapPreview } from './useMapPreview.native';
import type { MapPreviewCopy } from '../../../copy/data-display';
import { useAnnouncement } from '../../../platform/announce.native';
import { webAria } from '../../../platform/aria';
import { focusOn } from '../../../platform/focus.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';

type MapParts = ReturnType<typeof useMapPreview>;

interface MapFieldProps {
  settings: ResolvedMapPreviewProps;
  copy: Required<MapPreviewCopy>;
  parts: MapParts;
  moving: boolean;
}

/** VoiceOver has no live region, so it is told a change of place; the first one is only read. */
function useMoved(label: string, still: boolean): void {
  const heard = React.useRef(label);
  const news = still && heard.current !== label ? label : '';
  React.useEffect(() => {
    if (still) heard.current = label;
  }, [label, still]);
  useAnnouncement(news, 'polite');
}

/** The map itself: one image to a reader, and the markers beside it. */
function MapField({ settings, copy, parts, moving }: MapFieldProps): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  const bounce = useBounce(moving);
  const { view, gestures } = parts;
  const { markerPosition: position, zoom, mapType, panOffset } = view;
  const label = copy.viewDescription(position.lat.toFixed(4), position.lng.toFixed(4), zoom);
  useMoved(label, !gestures.dragging);
  const markers = settings.markers;
  return (
    <View
      testID="map-field"
      {...gestures.handlers}
      style={[StyleSheet.absoluteFill, settings.interactive ? KEEPS_TOUCH : null]}
    >
      <View
        testID="map-preview-container"
        accessible
        role="img"
        aria-label={label}
        aria-live={gestures.dragging ? 'off' : 'polite'}
        {...webAria({ 'aria-atomic': 'true' })}
        tabIndex={0}
        {...handlers}
        style={[
          StyleSheet.absoluteFill,
          styles.ring,
          { outlineColor: theme.palette.primary.main, outlineWidth: focused ? 2 : 0 },
        ]}
      >
        <MapSurface zoom={zoom} mapType={mapType} position={position} panOffset={panOffset} />
        {settings.marker && markers.length === 0 ? <CentreMarker bounce={bounce} /> : null}
      </View>
      {settings.showHeatmap && settings.heatmapData.length > 0 ? (
        <HeatmapOverlay points={settings.heatmapData} />
      ) : null}
      {settings.showRoute ? (
        <RouteOverlay color={settings.routeColor || theme.palette.primary.main} moving={moving} />
      ) : null}
      <MapMarkers markers={markers} centre={position} bounce={bounce} copy={copy} />
    </View>
  );
}

interface MapBodyProps extends MapFieldProps {
  height: number | undefined;
  fullscreen: boolean;
  fullscreenRef: React.Ref<View>;
  onToggleFullscreen: () => void;
  /** What the device's bars cover of a map that fills the window. */
  insets?: ViewStyle;
}

function MapBody({ height, fullscreen, fullscreenRef, onToggleFullscreen, insets, ...field }: MapBodyProps): React.JSX.Element {
  const { settings, copy, parts } = field;
  const { view, controls, search } = parts;
  return (
    <>
      <MapField {...field} />
      <View style={[StyleSheet.absoluteFill, styles.chrome, insets]}>
        <MapChrome
          copy={copy}
          position={view.markerPosition}
          zoom={view.zoom}
          mapType={view.mapType}
          height={height}
          showControls={settings.showControls}
          fullscreen={fullscreen}
          fullscreenRef={fullscreenRef}
          onZoomIn={controls.handleZoomIn}
          onZoomOut={controls.handleZoomOut}
          onCenter={controls.handleCenter}
          onToggleMapType={controls.handleToggleMapType}
          onToggleFullscreen={onToggleFullscreen}
          search={
            settings.showSearch
              ? {
                  value: search.searchValue,
                  placeholder: settings.searchPlaceholder ?? copy.searchPlaceholder,
                  busy: search.isSearching,
                  onChange: search.setSearchValue,
                  onSubmit: () => void search.search(),
                }
              : null
          }
        />
      </View>
    </>
  );
}

/** Open or not, and where the focus goes: the button that closes the map, then the one that opened it. */
function useFullscreen() {
  const [open, setOpen] = React.useState(false);
  const opener = React.useRef<View>(null);
  const closer = React.useRef<View>(null);
  const wasOpen = React.useRef(false);
  const giveBack = React.useCallback(() => focusOn(opener.current), []);
  React.useEffect(() => {
    if (open) focusOn(closer.current);
    // Android never says its modal is gone. The others do, and take a focus given before that away.
    else if (wasOpen.current && Platform.OS === 'android') giveBack();
    wasOpen.current = open;
  }, [open, giveBack]);
  return { open, opener, closer, giveBack, toggle: () => setOpen((was) => !was), close: () => setOpen(false) };
}

/**
 * The native map preview: the web's stand-in map, drawn with views and
 * react-native-svg. One finger drags the marker, two pan the ground.
 */
export function MapPreview({ style, ...given }: MapPreviewProps): React.JSX.Element {
  const settings = resolveMapPreviewProps(given);
  const copy = resolveMapCopy(settings.copy);
  const theme = useUiTheme();
  const { background, divider } = theme.palette;
  const reduced = useReducedMotion();
  const window = useWindowDimensions();
  const insets = React.useContext(SafeAreaInsetsContext);
  const parts = useMapPreview(settings);
  const fullscreen = useFullscreen();

  const moving = settings.animated && !reduced;
  const height = mapHeight(settings.height, window.height);
  const inDp = typeof height === 'number';
  const glass = settings.variant === 'glass';
  const paper: Ground = [
    { color: background.paper, opacity: glass ? 0.7 : 0.9 },
    { color: background.paper, opacity: glass ? 0.7 : 0.8 },
  ];
  const shared = { settings, copy, parts, moving, onToggleFullscreen: fullscreen.toggle };

  return (
    <View
      style={[
        styles.frame,
        {
          borderRadius: theme.radius.md * 2,
          borderColor: alpha(divider, glass ? 0.1 : 0.18),
          boxShadow: glass ? undefined : ELEVATION_SHADOWS[2],
        },
        inDp ? null : { height },
        style,
      ]}
    >
      <View style={[styles.clip, { borderRadius: theme.radius.md * 2 - 1 }, inDp ? { height } : styles.fill]}>
        <GroundFill ground={paper} style={StyleSheet.absoluteFill} />
        {fullscreen.open ? null : (
          <MapBody
            {...shared}
            fullscreen={false}
            fullscreenRef={fullscreen.opener}
            height={inDp ? height : undefined}
          />
        )}
      </View>
      <Modal
        visible={fullscreen.open}
        aria-label={copy.fullscreen}
        onRequestClose={fullscreen.close}
        onDismiss={fullscreen.giveBack}
        supportedOrientations={['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right']}
        statusBarTranslucent={insets !== null}
        navigationBarTranslucent={insets !== null}
      >
        <View testID="map-fullscreen" style={[styles.fill, { backgroundColor: background.paper }]}>
          <MapBody
            {...shared}
            fullscreen
            fullscreenRef={fullscreen.closer}
            height={window.height - (insets?.top ?? 0) - (insets?.bottom ?? 0)}
            insets={insets ?? undefined}
          />
        </View>
      </Modal>
    </View>
  );
}

/** A browser scrolls the page under a finger unless told not to; a device asks the gesture instead. */
const KEEPS_TOUCH = Platform.OS === 'web' ? ({ touchAction: 'none' } as ViewProps['style']) : null;

const styles = StyleSheet.create({
  frame: { width: '100%', borderWidth: 1 },
  clip: { overflow: 'hidden' },
  fill: { flex: 1 },
  chrome: { pointerEvents: 'box-none' },
  ring: { outlineStyle: 'solid', outlineOffset: -2 },
});
