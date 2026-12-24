import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { type EdgeInsets, useEdgeInsets } from './Lightbox.insets.native';
import { makeTestId } from './Lightbox.logic';
import { CAPTION_OVER_STRIP, COUNTER, EDGE, LIGHTBOX_DEFAULTS, PANEL, SWIPE_DISTANCE, ZOOM_MS } from './Lightbox.metrics';
import { BACKDROP, WORDS_GROUND, WORDS_INK } from './Lightbox.paint.native';
import { LightboxCopyProvider } from './lightbox-copy-context';
import type { LightboxProps, LightboxRef } from './Lightbox.types.native';
import { LightboxControls } from './LightboxControls.native';
import { LightboxPhoto, LightboxVideo } from './LightboxPhoto.native';
import { LightboxThumbnails } from './LightboxThumbnails.native';
import { type LightboxState, type ResolvedLightboxProps, useLightbox } from './useLightbox.native';
import { HostlessModal } from '../../../platform/hostless-modal.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { useSwipe } from '../../../platform/use-swipe.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { withDefaults } from '../../../utils/withDefaults';

/** How far a drag moves before it is one, and how far it must go to count. */
const SWIPE = { axis: 'both', slop: 8, distance: SWIPE_DISTANCE } as const;

/**
 * The fade of this opening or closing, chosen as it starts and kept: changing
 * it on an open modal would play it again. Until the system has said whether
 * motion is welcome there is none, so a viewer mounted open just appears.
 */
function useFade(isOpen: boolean, reducedMotion: boolean): 'fade' | 'none' {
  const [turn, setTurn] = React.useState<{ isOpen: boolean; animation: 'fade' | 'none' }>({ isOpen, animation: 'none' });
  if (turn.isOpen !== isOpen) setTurn({ isOpen, animation: reducedMotion ? 'none' : 'fade' });
  return turn.animation;
}

interface StageProps {
  props: ResolvedLightboxProps;
  state: LightboxState;
  insets: EdgeInsets;
  testId: (suffix: string) => string;
}

/** The open item: a photo, or the name of a video. */
function Media({ props: { items, copy }, state, testId, duration }: StageProps & { duration: number }): React.JSX.Element | null {
  const { item, index, zoom } = state;
  if (!item) return null;
  if (item.type === 'video') return <LightboxVideo label={item.alt || copy.videoFallback(index + 1, items.length)} testId={testId} />;
  return (
    <LightboxPhoto
      // A new photo starts from its own spinner, in its own place.
      key={item.src}
      src={item.src}
      label={item.alt || copy.imageFallback(index + 1, items.length)}
      zoom={zoom}
      duration={duration}
      testId={testId}
      onDoubleTap={() => {
        if (!state.canZoom) return;
        if (state.isZoomedIn) state.resetZoom();
        else state.zoomIn();
      }}
      onFailedChange={state.onFailedChange}
    />
  );
}

/** What is only read over the photo, and lets every touch through to it. */
function Words({ props: { items, showCaptions, thumbnails }, state, insets, testId }: StageProps): React.JSX.Element {
  const theme = useUiTheme();
  const caption = showCaptions ? state.item?.caption : undefined;
  const bottom = (thumbnails ? CAPTION_OVER_STRIP : EDGE) + insets.bottom;
  return (
    <>
      {Boolean(caption) && (
        <View pointerEvents="none" style={[styles.captionPlace, { bottom }]}>
          <View testID={testId('caption')} style={styles.caption}>
            <Text style={[muiTypeStyle(theme, 'body1'), styles.captionWords]}>{caption}</Text>
          </View>
        </View>
      )}
      {items.length > 1 && (
        <View pointerEvents="none" style={[styles.counter, { top: COUNTER.top + insets.top, right: EDGE + insets.right }]}>
          <Text testID={testId('counter')} aria-live="polite" style={[muiTypeStyle(theme, 'body1', COUNTER.fontSize), styles.words]}>
            {`${state.index + 1} / ${items.length}`}
          </Text>
        </View>
      )}
    </>
  );
}

/**
 * The native photo viewer: a full-screen React Native `Modal`, which the
 * platform draws above everything. A swipe pages it and a swipe down closes
 * it, as do Android's Back and, in a browser, Escape. Two taps or the buttons
 * zoom the photo, and then a finger pans it and no longer pages.
 */
export const Lightbox = React.forwardRef<LightboxRef, LightboxProps>((given, ref) => {
  const props = withDefaults(given, LIGHTBOX_DEFAULTS as Partial<LightboxProps>) as ResolvedLightboxProps;
  const { copy, isOpen, items, dataTestId } = props;
  const testId = makeTestId(dataTestId);
  const insets = useEdgeInsets();
  const reducedMotion = useReducedMotion();
  const animationType = useFade(isOpen, reducedMotion);
  const state = useLightbox(props, ref);
  const swipe = useSwipe({ ...SWIPE, enabled: isOpen && !state.isZoomedIn, onSwipe: state.onSwipe });

  const name = state.item && `${copy.dialogLabel} - ${state.item.alt || copy.itemPosition(state.index + 1, items.length)}`;
  const stage = { props, state, insets, testId };

  return (
    <LightboxCopyProvider copy={copy}>
      <HostlessModal
        visible={isOpen}
        transparent
        // Under the system bars, where the insets are counted from.
        statusBarTranslucent
        navigationBarTranslucent
        supportedOrientations={['portrait', 'landscape']}
        animationType={animationType}
        onRequestClose={state.close}
        aria-label={name ?? copy.dialogLabel}
      >
        <View testID={dataTestId || 'lightbox'} style={[styles.ground, given.style]}>
          <View {...swipe.swipeProps} testID={testId('content')} style={[styles.stage, swipe.swipeStyle]}>
            <Media {...stage} duration={reducedMotion ? 0 : ZOOM_MS} />
            <Words {...stage} />
            <LightboxControls {...stage} />
          </View>
          {props.thumbnails && items.length > 1 && (
            <LightboxThumbnails items={items} currentIndex={state.index} insets={insets} testId={testId} onSelect={state.goTo} />
          )}
        </View>
      </HostlessModal>
    </LightboxCopyProvider>
  );
});

Lightbox.displayName = 'Lightbox';
// Drawn in a layer over the screen, open or closed: nothing in place, as `Dialog`.
(Lightbox as InlineLevel).inlineLevel = true;

const styles = StyleSheet.create({
  ground: { flex: 1, backgroundColor: BACKDROP },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  words: { color: WORDS_INK },
  captionPlace: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  caption: { maxWidth: PANEL.captionMaxWidth, padding: PANEL.captionPadding, borderRadius: PANEL.radius, backgroundColor: WORDS_GROUND },
  captionWords: { color: WORDS_INK, textAlign: 'center' },
  counter: {
    position: 'absolute',
    paddingVertical: COUNTER.paddingY,
    paddingHorizontal: COUNTER.paddingX,
    borderRadius: PANEL.radius,
    backgroundColor: WORDS_GROUND,
  },
});
