/** What the native `LazyImage` draws while it loads, and after it failed. */
import * as React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { LAZY_IMAGE_SPINNER } from './LazyImage.metrics';
import { Picture, type PictureSize, pictureSize } from './LazyImage.picture.native';
import type { ResolvedNativeProps } from './LazyImage.state.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { renderTextChildren } from '../../../platform/text-children';
import { OnPageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { Skeleton } from '../../layout/Skeleton/Skeleton.native';

interface LoadingProps {
  props: ResolvedNativeProps;
  kind: ResolvedNativeProps['loadingState'];
  /** The placeholder's own size, which shapes an unsized box until the picture loads. */
  onPlaceholderSize: (size: PictureSize | null) => void;
  onPlaceholderError: () => void;
}

function Spinner({ props }: { props: ResolvedNativeProps }): React.JSX.Element {
  const theme = useUiTheme();
  const { size = LAZY_IMAGE_SPINNER.size, color = theme.palette.primary.main } = props.spinnerProps;
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]}>
      {/* Its own ground: the spinner may stand over a photo or a dark page. */}
      <View
        style={{
          padding: theme.spacing(LAZY_IMAGE_SPINNER.padding),
          borderRadius: theme.radius.full,
          backgroundColor: alpha(theme.palette.background.paper, LAZY_IMAGE_SPINNER.ground),
        }}
      >
        <ActivityIndicator
          size={typeof size === 'number' ? size : LAZY_IMAGE_SPINNER.size}
          color={color}
          testID={`${props['data-testid']}-spinner`}
        />
      </View>
    </View>
  );
}

export function Loading({ props, kind, onPlaceholderSize, onPlaceholderError }: LoadingProps) {
  const testId = props['data-testid'];
  if (kind === 'spinner') return <Spinner props={props} />;
  if (kind === 'skeleton') {
    return (
      <Skeleton
        variant={props.skeletonProps.variant ?? 'rectangular'}
        animation={props.skeletonProps.animation ?? 'pulse'}
        intensity={props.skeletonProps.intensity}
        width="100%"
        height="100%"
        borderRadius={props.borderRadius}
        data-testid={`${testId}-skeleton`}
      />
    );
  }
  if (kind !== 'placeholder' || !props.placeholder) return null;
  return (
    <Picture
      uri={props.placeholder}
      alt={props.placeholderAlt ?? EN_US_UI_LABELS.lazyImage.loadingAlt(props.alt)}
      objectFit={props.objectFit}
      testID={`${testId}-placeholder`}
      shown
      fadeMs={0}
      onLoad={(event) => onPlaceholderSize(pictureSize(event))}
      onError={onPlaceholderError}
    />
  );
}

/** The caller's content, or the fallback's name, on a ground of its own. */
function FallbackGround({ testID, children }: { testID: string; children: React.ReactNode }) {
  const theme = useUiTheme();
  return (
    <OnPageTheme>
      <View testID={testID} style={[StyleSheet.absoluteFill, { backgroundColor: theme.palette.background.paper }]}>
        <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: theme.palette.action.disabledBackground }]}>
          {renderTextChildren(children, {
            color: theme.palette.text.primary,
            fontSize: theme.typography.sizes.sm.fontSize,
            textAlign: 'center',
          })}
        </View>
      </View>
    </OnPageTheme>
  );
}

/**
 * A `string` fallback is a picture's address; one that cannot be read leaves its
 * name, as a browser does. Anything else is the caller's own content; bare text
 * in it (a number, a list of strings) gets its `Text`, which React Native
 * requires.
 */
export function Fallback({ props, onSize }: { props: ResolvedNativeProps; onSize: (size: PictureSize | null) => void }) {
  const [broken, setBroken] = React.useState(false);
  const { fallback } = props;
  const testID = `${props['data-testid']}-fallback`;
  if (!fallback) return null;
  if (typeof fallback !== 'string') return <FallbackGround testID={testID}>{fallback}</FallbackGround>;
  const alt = props.fallbackAlt ?? EN_US_UI_LABELS.lazyImage.fallbackAlt(props.alt);
  if (broken) return <FallbackGround testID={testID}>{alt}</FallbackGround>;
  return (
    <Picture
      uri={fallback}
      alt={alt}
      objectFit={props.objectFit}
      testID={testID}
      shown
      fadeMs={0}
      onLoad={(event) => onSize(pictureSize(event))}
      onError={() => setBroken(true)}
    />
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
