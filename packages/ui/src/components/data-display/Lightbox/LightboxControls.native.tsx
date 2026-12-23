import * as React from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { CONTROL, EDGE } from './Lightbox.metrics';
import { CONTROL_GROUND, DISABLED_INK, glyphInk, WORDS_GROUND } from './Lightbox.paint.native';
import { useLightboxCopy } from './lightbox-copy-context';
import type { EdgeInsets } from './Lightbox.insets.native';
import type { ResolvedLightboxProps, LightboxState } from './useLightbox.native';
import { Icon } from '../../../icons/Icon.native';
import RestartAlt from '../../../icons/glyphs/RestartAlt';
import ZoomIn from '../../../icons/glyphs/ZoomIn';
import ZoomOut from '../../../icons/glyphs/ZoomOut';
import type { IconGlyph } from '../../../icons/Icon.types';
import type { IconName } from '../../../icons/paths.generated';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

interface ControlProps {
  /** A built-in glyph by its name, any other by its module. */
  glyph: IconName | IconGlyph;
  label: string;
  testID: string;
  onPress: () => void;
  disabled?: boolean;
  style?: ViewStyle;
}

/** One round button: a glyph on its own dark ground, darker while pressed. */
function Control({ glyph, label, testID, onPress, disabled = false, style }: ControlProps): React.JSX.Element {
  const theme = useUiTheme();
  const color = disabled ? DISABLED_INK : glyphInk(theme);
  return (
    <Pressable
      testID={testID}
      role="button"
      aria-label={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={CONTROL.gap / 2}
      style={({ pressed }) => [styles.control, pressed && styles.pressed, style]}
    >
      {typeof glyph === 'string' ? <Icon name={glyph} color={color} /> : <Icon glyph={glyph} color={color} />}
    </Pressable>
  );
}

export interface LightboxControlsProps {
  props: ResolvedLightboxProps;
  state: LightboxState;
  insets: EdgeInsets;
  testId: (suffix: string) => string;
}

/** The two arrows; a gallery that does not loop has nowhere to go past either end. */
function Arrows({ props: { items, loop }, state, insets, testId }: LightboxControlsProps): React.JSX.Element {
  const copy = useLightboxCopy();
  return (
    <>
      <View pointerEvents="box-none" style={[styles.arrow, { left: EDGE + insets.left }]}>
        <Control glyph="ChevronLeft" label={copy.previous} testID={testId('prev')} onPress={state.prev} disabled={!loop && state.index === 0} />
      </View>
      <View pointerEvents="box-none" style={[styles.arrow, { right: EDGE + insets.right }]}>
        <Control glyph="ChevronRight" label={copy.next} testID={testId('next')} onPress={state.next} disabled={!loop && state.index === items.length - 1} />
      </View>
    </>
  );
}

function ZoomControls({ state, insets, testId }: LightboxControlsProps): React.JSX.Element {
  const copy = useLightboxCopy();
  const { width, height } = useWindowDimensions();
  // A phone on its side is too low for a column above the arrow.
  const flexDirection = width > height ? 'row' : 'column';
  return (
    <View testID={testId('zoom-controls')} style={[styles.zoom, { top: EDGE + insets.top, left: EDGE + insets.left, flexDirection }]}>
      <Control glyph={ZoomIn} label={copy.zoomIn} testID={testId('zoom-in')} onPress={state.zoomIn} />
      <Control glyph={ZoomOut} label={copy.zoomOut} testID={testId('zoom-out')} onPress={state.zoomOut} />
      <Control glyph={RestartAlt} label={copy.resetZoom} testID={testId('zoom-reset')} onPress={state.resetZoom} />
    </View>
  );
}

/** Everything that is pressed over the photo: step, zoom, slideshow and close. */
export function LightboxControls(all: LightboxControlsProps): React.JSX.Element {
  const { props, state, insets, testId } = all;
  const copy = useLightboxCopy();
  const isMany = props.items.length > 1;
  return (
    <>
      {props.showControls && isMany && <Arrows {...all} />}
      {state.canZoom && <ZoomControls {...all} />}
      {Boolean(props.autoplay) && isMany && (
        <View pointerEvents="box-none" style={[styles.autoplay, { top: EDGE + insets.top }]}>
          <Control
            glyph={state.isPlaying ? 'Pause' : 'PlayArrow'}
            label={state.isPlaying ? copy.pause : copy.play}
            testID={testId('autoplay')}
            onPress={state.togglePlaying}
          />
        </View>
      )}
      <Control
        glyph="Close"
        label={copy.close}
        testID={testId('close')}
        onPress={state.close}
        style={{ position: 'absolute', top: EDGE + insets.top, right: EDGE + insets.right }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  control: {
    width: CONTROL.size,
    height: CONTROL.size,
    borderRadius: CONTROL.size / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: CONTROL_GROUND,
  },
  pressed: { backgroundColor: WORDS_GROUND },
  arrow: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' },
  zoom: { position: 'absolute', gap: CONTROL.gap },
  autoplay: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});
