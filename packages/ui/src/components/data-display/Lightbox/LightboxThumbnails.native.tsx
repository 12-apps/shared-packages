import * as React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { LightboxItem } from './Lightbox.base';
import type { EdgeInsets } from './Lightbox.insets.native';
import { isImageItem } from './Lightbox.logic';
import { EDGE, PANEL, THUMBNAIL } from './Lightbox.metrics';
import { CONTROL_GROUND, GLYPH_INK, THUMBNAIL_TILE } from './Lightbox.paint.native';
import { useLightboxCopy } from './lightbox-copy-context';
import { Icon } from '../../../icons/Icon.native';

export interface LightboxThumbnailsProps {
  items: LightboxItem[];
  currentIndex: number;
  insets: EdgeInsets;
  testId: (suffix: string) => string;
  onSelect: (index: number) => void;
}

/** The filmstrip. It scrolls sideways, so it sits outside the view that hears swipes. */
export function LightboxThumbnails({ items, currentIndex, insets, testId, onSelect }: LightboxThumbnailsProps): React.JSX.Element {
  const copy = useLightboxCopy();
  return (
    <View pointerEvents="box-none" style={[styles.place, { bottom: EDGE + insets.bottom }]}>
      <ScrollView
        horizontal
        testID={testId('thumbnails')}
        showsHorizontalScrollIndicator={false}
        style={styles.strip}
        contentContainerStyle={styles.frames}
      >
        {items.map((item, index) => {
          const label = item.alt || copy.thumbnailFallback(index + 1);
          return (
            <Pressable
              key={`${item.src}-${index}`}
              testID={testId(`thumbnail-${index}`)}
              role="button"
              aria-label={label}
              accessibilityState={{ selected: index === currentIndex }}
              hitSlop={PANEL.stripGap / 2}
              onPress={() => onSelect(index)}
              style={[styles.frame, index === currentIndex && styles.current]}
            >
              {isImageItem(item) ? (
                <Image source={{ uri: item.src }} resizeMode="cover" fadeDuration={0} accessible={false} aria-label={label} style={styles.photo} />
              ) : (
                <Icon name="PlayArrow" size={THUMBNAIL.glyph} color={GLYPH_INK} />
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  strip: { flexGrow: 0, maxWidth: PANEL.stripMaxWidth, borderRadius: PANEL.radius, backgroundColor: CONTROL_GROUND },
  frames: { gap: PANEL.stripGap, padding: PANEL.stripPadding },
  frame: {
    width: THUMBNAIL.width,
    height: THUMBNAIL.height,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: THUMBNAIL.border,
    borderColor: 'transparent',
    borderRadius: PANEL.thumbnailRadius,
    overflow: 'hidden',
    backgroundColor: THUMBNAIL_TILE,
  },
  current: { borderColor: GLYPH_INK },
  photo: { width: '100%', height: '100%' },
});
