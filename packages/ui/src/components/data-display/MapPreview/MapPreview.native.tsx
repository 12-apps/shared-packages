import * as React from 'react';
import {
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { MapChrome } from './MapChrome.native';
import { laidGround, type Ground } from './mapGround';
import { GroundFill } from './GroundFill.native';
import { CentreMarker, MapMarkers, useBounce } from './MapMarkers.native';
import { HeatmapOverlay, RouteOverlay } from './MapOverlays.native';
import { mapHeight } from './mapPosition.native';
import type { MapPreviewProps } from './MapPreview.types.native';
import { resolveMapCopy, resolveMapPreviewProps, type ResolvedMapPreviewProps } from './mapProps';
import { MapSurface } from './MapSurface.native';
import { useDrawnHeight } from './useDrawnHeight.native';
import { useMapPreview } from './useMapPreview.native';
import type { MapPreviewCopy } from '../../../copy/data-display';
import { useAnnouncement } from '../../../platform/announce.native';
import { webAria } from '../../../platform/aria';
import { focusOn } from '../../../platform/focus.native';
import { claimFocus } from '../../../platform/focused-field.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { OnPageTheme, PageModal } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { ELEVATION_SHADOWS, MAP_SURFACE } from '../../../tokens/ink.core';

type MapParts = ReturnType<typeof useMapPreview>;

/** The card's corners inside its hairline, where the map is cut. */
const clipRadius = ({ radius }: ReturnType<typeof useUiTheme>): number => radius.md * 2 - 1;

interface MapFieldProps {
  settings: ResolvedMapPreviewProps;
  copy: Required<MapPreviewCopy>;
  parts: MapParts;
  moving: boolean;
  fullscreen: boolean;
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

/** The last thing drawn on the map: under the ground it is not seen. Its corners are the card's, or the window's. */
function MapFocusRing({ square }: { square: boolean }): React.JSX.Element {
  const theme = useUiTheme();
  const edge = { borderColor: theme.palette.primary.main, borderRadius: square ? 0 : clipRadius(theme) };
  return <View testID="map-focus-ring" style={[StyleSheet.absoluteFill, styles.ring, edge]} />;
}

/** The map itself: one image to a reader, and the markers beside it. */
function MapField({
  settings,
  copy,
  parts,
  moving,
  fullscreen,
  ground,
}: MapFieldProps & { ground: Ground }): React.JSX.Element {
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
        style={StyleSheet.absoluteFill}
      >
        <MapSurface zoom={zoom} mapType={mapType} ground={ground} position={position} panOffset={panOffset} />
        {settings.marker && markers.length === 0 ? <CentreMarker bounce={bounce} /> : null}
      </View>
      {settings.showHeatmap && settings.heatmapData.length > 0 ? (
        <HeatmapOverlay points={settings.heatmapData} />
      ) : null}
      {settings.showRoute ? (
        <RouteOverlay color={settings.routeColor || theme.palette.primary.main} moving={moving} />
      ) : null}
      <MapMarkers markers={markers} centre={position} bounce={bounce} copy={copy} />
      {focused ? <MapFocusRing square={fullscreen} /> : null}
    </View>
  );
}

interface MapBodyProps extends MapFieldProps {
  /** The height it should have, where that is a number. */
  height: number | undefined;
  fullscreenRef: React.Ref<View>;
  onToggleFullscreen: () => void;
  /** What the device's bars cover of a map that fills the window. */
  insets?: ViewStyle;
}

function MapBody({ height, fullscreenRef, onToggleFullscreen, insets, ...field }: MapBodyProps): React.JSX.Element {
  const { settings, copy, parts, fullscreen } = field;
  const { view, controls, search } = parts;
  const drawn = useDrawnHeight(height);
  // Read here: inside `OnPageTheme` the stops of a surface around are no longer known.
  const ground = laidGround(view.mapType, useUiTheme(), MAP_SURFACE);
  return (
    <OnPageTheme>
      <MapField {...field} ground={ground} />
      <View testID="map-chrome" {...drawn.box} style={[StyleSheet.absoluteFill, styles.chrome, insets]}>
        <MapChrome
          copy={copy}
          position={view.markerPosition}
          zoom={view.zoom}
          mapType={view.mapType}
          height={drawn.height}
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
    </OnPageTheme>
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

/** The card the map lies on: its edge, its paper and its height, a number or a share of the parent's. */
function MapCard({
  glass,
  height,
  style,
  children,
}: Pick<MapPreviewProps, 'style'> & {
  glass: boolean;
  height: ReturnType<typeof mapHeight>;
  children: React.ReactNode;
}): React.JSX.Element {
  const theme = useUiTheme();
  const { background, divider } = theme.palette;
  const inDp = typeof height === 'number';
  const paper: Ground = [
    { color: background.paper, opacity: glass ? 0.7 : 0.9 },
    { color: background.paper, opacity: glass ? 0.7 : 0.8 },
  ];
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
      <View style={[styles.clip, { borderRadius: clipRadius(theme) }, inDp ? { height } : styles.fill]}>
        <GroundFill ground={paper} style={StyleSheet.absoluteFill} />
        {children}
      </View>
    </View>
  );
}

type MapWindowProps = Omit<MapBodyProps, 'height' | 'fullscreen' | 'insets'> & {
  open: boolean;
  onClose: () => void;
  onDismiss: () => void;
};

/** The map over the whole window, its pieces clear of the bars of the device. */
function MapWindow({ open, onClose, onDismiss, ...body }: MapWindowProps): React.JSX.Element {
  const { palette } = useUiTheme();
  const window = useWindowDimensions();
  const insets = React.useContext(SafeAreaInsetsContext);
  const { top = 0, bottom = 0 } = insets ?? {};
  return (
    <PageModal
      visible={open}
      aria-label={body.copy.fullscreen}
      onRequestClose={onClose}
      onDismiss={onDismiss}
      supportedOrientations={['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right']}
      statusBarTranslucent={insets !== null}
      navigationBarTranslucent={insets !== null}
    >
      <View
        testID="map-fullscreen"
        onFocus={claimFocus}
        style={[styles.fill, { backgroundColor: palette.background.paper }]}
      >
        <MapBody {...body} fullscreen height={window.height - top - bottom} insets={insets ?? undefined} />
      </View>
    </PageModal>
  );
}

/**
 * The native map preview: the web's stand-in map, drawn with views and
 * react-native-svg. One finger drags the marker, two pan the ground.
 */
export function MapPreview({ style, ...given }: MapPreviewProps): React.JSX.Element {
  const settings = resolveMapPreviewProps(given);
  const copy = resolveMapCopy(settings.copy);
  const reduced = useReducedMotion();
  const window = useWindowDimensions();
  const parts = useMapPreview(settings);
  const { open, opener, closer, giveBack, toggle, close } = useFullscreen();

  const height = mapHeight(settings.height, window.height);
  const shared = { settings, copy, parts, moving: settings.animated && !reduced, onToggleFullscreen: toggle };

  return (
    <>
      <MapCard glass={settings.variant === 'glass'} height={height} style={style}>
        {open ? null : (
          <MapBody
            {...shared}
            fullscreen={false}
            fullscreenRef={opener}
            height={typeof height === 'number' ? height : undefined}
          />
        )}
      </MapCard>
      <MapWindow {...shared} open={open} fullscreenRef={closer} onClose={close} onDismiss={giveBack} />
    </>
  );
}

/** A browser scrolls the page under a finger unless told not to; a device asks the gesture instead. */
const KEEPS_TOUCH = Platform.OS === 'web' ? ({ touchAction: 'none' } as ViewProps['style']) : null;

const styles = StyleSheet.create({
  frame: { width: '100%', borderWidth: 1 },
  // As tall as the prop says, unless the host's style makes the card another height.
  clip: { overflow: 'hidden', flexGrow: 1, flexShrink: 1 },
  fill: { flex: 1 },
  chrome: { pointerEvents: 'box-none' },
  ring: { borderWidth: 2, pointerEvents: 'none' },
});

(MapPreview as InlineLevel).inlineLevel = false;
